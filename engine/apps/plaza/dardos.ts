// dardos on the page (v1, loaded lazily by main.ts with the first dartboard): the throwing view that opens while you
// have a turn, plus the bridge to the 3D boards (view.dardos) and to the board on your real wall (view.dardosAR).
// · PC (mouse): the crosshair follows the mouse with a little hand sway (it settles when you press, drifts if you hold too
//   long); PRESS and HOLD: the power bar beside the board fills and empties (its marked window = a straight throw, the width the
//   SERVER judges: ZONA_FUERZA); RELEASE: the dart goes, and for a moment the bar shows where you let go (PERFECTO / CASI /
//   FLOJO ↓ / FUERTE ↑) and the board where you aimed and where the dart landed.
// · Phone (touch): put your finger on the board (the crosshair sits a bit above it, so you see it) and FLICK upward:
//   the faster the flick, the harder the throw (a lazy one drops, a wild one climbs); the aim is where the flick began.
// · Keyboard: arrows or WASD aim (Shift = fine step), hold Space and release to throw, Esc leaves.
// · VR (where the device has it): take a dart with the grip or a pinch and throw it with your hand (dardos-vr.ts).
// · AR (where the device has it): «En tu pared (AR)» — the board hangs on your real wall, life size (dardos-ar in
//   packages/render/src/piezas/dardos/dardos.ts).
// · From afar (R4): a board of a world with `remoto` is offered on the page as a chip «Dardos: jugar en <diana>» (dardos-unirse.ts);
//   it opens this view in its LOBBY: the board's state, «Jugar desde aquí» (a flat screen: joins `desde: lejos`) and «En tu pared
//   (AR)» (joins when the board hangs on the wall). The server decides who may join.
// Everything asked goes through the controller (features/dardos/client.ts): the server decides where each dart lands.
import { RANGO, capa } from "./capas.ts";
import { boton, botonera } from "./piezas.ts";
import { accesoActividad, enActividades } from "./actividades-datos.ts";
import { teclado } from "./teclado.ts";
import { teclaDeBoton } from "./interruptor-ui.ts";
import { puedeLanzar } from "../../packages/render/src/piezas/dardos/dardos-duelo.ts";
import { tx, ligar, idiomaActivo } from "../../packages/feature/src/idioma.ts";
import { pintarDiana, caraAPixel, pixelACara, potenciaDe, PINTADA, PASOS_GUIA } from "../../packages/render/src/index.ts";
import type { DianaAR, GestoAR, TiroAR } from "../../packages/render/src/index.ts";
import { tiroDeGesto } from "./dardos-ar-tiro.ts";
import { sonar } from "./sonar.ts"; // a headset in AR: the dart is thrown with your arm (VR maths)
import { esTactil } from "./perfil-aparato.ts"; // U25: touch controls or not, one answer for the whole page
import { FUERZA_IDEAL, DARDOS_TURNO, ZONA_FUERZA } from "../../features/dardos/feature.ts";
import type { Via } from "../../features/dardos/feature.ts";
import { etiquetaSuelta, SUELTA_MS, ATERRIZAJE_MS, amplitudVaiven, amplitudTrasSoltar, VAIVEN_REPOSO, vaivenDe, PASO, PASO_FINO, TECLAS_APUNTAR } from "../../features/dardos/barra.ts";
import type { Suelta } from "../../features/dardos/barra.ts";

import { montarEntrada, estadoEntrada, estaLejos } from "./dardos-unirse.ts"; // R4: the way in from afar
import type * as THREE from "three/webgpu"; // AR10: only the types of the table's hit and camera
import type { JuegoAR } from "../../packages/render/src/ar.ts";
import { crearDianaAR, esParedAR } from "../../packages/render/src/piezas/dardos/dardos.ts"; // AR10: the board is built synchronously for the table (same chunk as the plaza boards)
import { montarDuelo, elegirSitioAR, lineaDuelo } from "./dardos-duelo.ts"; // AR-D3: the duel in AR and one line in the HUD (AR-D4: and the sign over the plaza board)
import { guiaVista, marcarGuiaVista } from "./dardos-guia-vista.ts"; // the AR start guide, only the first time
import type { PlazaDianas } from "../../packages/render/src/piezas/dardos/dardos-duelo-plaza-3d.ts";

type Res = { ok: true } | { ok: false; why: string };
type Dardo = { quien: number; sitio: string; numero: number; x: number; y: number; sector: number; anillo: string; puntos: number; tirada: number; texto: string; cuando: number };
type Sitio = { id: string; nombre: string; x: number; y: number; z: number; radio: number; rumbo: number; ocupado: boolean; duelo?: boolean; remoto?: boolean; rondas?: number; espera?: boolean; jugadores?: number; equipos?: number };
type Estado = { sitio: string; dardos: number; tirada: number; ultimo: Dardo | null; fin: { dardos: number; puntos: number; cuando: number } | null; aviso: string; marcador: { dardos: number; puntos: number; mejorDardo: number; mejorTirada: number; dianas: number } };
type Dardos = {
  estado(): Readonly<Estado>; tirando(): boolean; sitios(): Sitio[]; clavados(sitio?: string): Dardo[];
  duelo(): import("../../packages/render/src/piezas/dardos/dardos-duelo.ts").DueloV | null; cambiar(): Res; empezar(): Res; jugar(sitio?: string, desde?: "sitio" | "pared" | "lejos"): Res; lanzar(x: number, y: number, fuerza: number, sitio?: string, via?: Via): Res; salir(): Res; retirar?(): Res;
  alCambiar(fn: (que: "estado" | "sitios" | "clavados" | "duelo") => void): () => void;
};
type Vista = {
  dardos: { sitios(l: Sitio[]): void; clavados(l: Dardo[]): void; apuntar(id: string, origen: { x: number; y: number; z: number }, dir: { x: number; y: number; z: number }): { x: number; y: number } | null } & { linea(id: string): { rumbo: number } | null } & Partial<PlazaDianas>;
  dardosAR(o: { alLanzar: (x: number, y: number, fuerza: number) => void; alColocar?: (pared: boolean) => void; zona?: number; tiro?: (g: GestoAR) => TiroAR; idioma?: () => string; alPie?: () => void; alBoton?: (abajo: boolean) => void; alGuia?: (paso: number, saltada?: boolean) => void; guiaVista?: () => boolean; envolver?: (j: DianaAR) => DianaAR }): Promise<DianaAR | null>;
  arSupported(): Promise<boolean>;
  vrSupported(): Promise<boolean>;
  ar: { exit(): Promise<void>; readonly jugando: boolean; readonly state?: string };
  vr: { active: boolean; nota?(t: string): void };
  manos?: { on(fn: (e: { tipo: string; lado?: "izq" | "der" }) => void): () => void; rayo(lado: "izq" | "der"): { origen: { x: number; y: number; z: number }; dir: { x: number; y: number; z: number } } | null; vibrar(lado: "izq" | "der", v?: number, ms?: number): void; ocupar?(nombre: string, fn: (lado: "izq" | "der") => boolean): () => void };
};

// ---- AR10: darts from the AR table ----
/** What `montarDardos` registers so the table can hang the board with its own hit: `apta` = there is a board this wall may join, `crear` builds the game. */
export type PuenteDardosMesa = { apta(): boolean; crear(hit: THREE.Matrix4, cam: THREE.Camera): JuegoAR | null };
let puente: PuenteDardosMesa | null = null;
/** Register (or, with the returned function, drop) the bridge. Only the latest registration is dropped by its own function. */
export function registrarDardosMesa(p: PuenteDardosMesa): () => void { puente = p; return () => { if (puente === p) puente = null; }; }
/** True when the table may offer darts: the page is mounted and a board of the world can take this wall. */
export const hayDardosMesa = (): boolean => !!puente?.apta();
/** The table's ray hit `hit` (a wall): the board hangs there at once (no second tap, no second session), with the same duel options as the
 *  «On your wall» button. null (and nothing registered/changed) when there is no apt board or the hit is not a wall: the table says why. Sync. */
export function crearDardosMesa(hit: THREE.Matrix4, cam: THREE.Camera): JuegoAR | null {
  if (!puente?.apta() || !esParedAR(hit)) return null;
  return puente.crear(hit, cam);
}

/** How long the turn's result stays (ms) after the third dart. */
export const RESULTADO_MS = 5000;
/** A flick this fast (canvas heights per second, upward) is a full-strength throw. */
export const FLICK_LLENO = 2.6;
/** The crosshair sits this far above the finger (px), so the finger never hides it. */
export const DEDO_PX = 56;
/** Slower than this upward (canvas heights per second) is a slide to aim, not a throw. */
export const FLICK_MIN = 0.12;
/** Strength of a flick (0-1) from its upward speed in canvas heights per second. Pure. */
export const fuerzaDeFlick = (alturasPorSegundo: number): number => Math.max(0, Math.min(1, alturasPorSegundo / FLICK_LLENO));

const CSS = ` /* i18n-ok: stylesheet */
#dardos-hud.pc:not(.lobby) { width: min(96vw, 540px); }
#dardos-hud .cuenta { flex: none; max-width: 50%; font-size: calc(14px * var(--escala-texto, 1)); text-align: right; }
#dardos-hud :is(.marcador,.duelo,.pista) { text-wrap: balance; }
#dardos-hud .mesa { display: flex; justify-content: center; gap: var(--n-e1); }
#dardos-hud .tablero { min-width: 0; width: min(100%, 340px, max(180px, 100dvh - var(--juego-pie, 100px) - 10.5em - 142px)); aspect-ratio: 1; touch-action: none; cursor: crosshair; }
#dardos-hud:has(.duelo:not([hidden])) .tablero { max-width: max(150px, 100dvh - var(--juego-pie, 100px) - 12em - 224px); }
@media (orientation: landscape) and (max-height: 500px) {
  #dardos-hud:not(.pc,.lobby) { grid-template-columns: 42% 1fr; align-items: center; --juego-pie: 76px; }
  #dardos-hud:not(.pc) .cabeza { padding-block: var(--n-e2); margin-bottom: 0; }
  #dardos-hud:not(.pc) :is(.cabeza,.marcador) { grid-column: 1 / -1; }
  #dardos-hud:not(.pc) .mesa { grid-row: 2 / span 4; }
}
#dardos-hud canvas.diana { width: 100%; height: 100%; display: block; border-radius: 50%; }
#dardos-hud .guia { position: relative; display: flex; padding-left: 40px; }
#dardos-hud .guia[hidden] { display: none; }
#dardos-hud canvas.barra { position: absolute; inset: 0 auto 0 0; width: 40px; height: 100%; }
#dardos-hud .rotulos { position: relative; width: 8em; font-size: calc(12px * var(--escala-texto, 1)); font-weight: 600; }
#dardos-hud .rotulos span { position: absolute; left: 4px; white-space: nowrap; }
#dardos-hud .rotulos .fuerte { top: 0; color: var(--n-grana); }
#dardos-hud .rotulos .medio { transform: translateY(50%); }
#dardos-hud .rotulos .flojo { bottom: 0; color: var(--n-texto2); }
#dardos-hud .rotulos.con-suelta span { opacity: .25; }
#dardos-hud .suelta { position: absolute; left: 0; margin: 0; padding: 1px 6px; border: 2px solid currentColor; border-radius: 6px; background: var(--n-sup); font-size: calc(14px * var(--escala-texto, 1)); font-weight: 900; white-space: nowrap; transform: translateY(50%); z-index: 2; }
#dardos-hud .suelta[hidden] { display: none; }
#dardos-hud .suelta.perfecto { color: var(--n-hecho); } #dardos-hud .suelta.fuerte { color: var(--n-grana); }
#dardos-hud .resultado:is(.alto,.triple,.doble,.diana) { color: var(--n-hecho); }
#dardos-hud.lobby :is(.mesa,.pista,.marcador,.duelo,.duelo-botones) { display: none; }
#dardos-hud.lobby .resultado { font-weight: 400; text-align: left; }`;

export function montarDardos(o: { dardos: Dardos; view: Vista; session: { entity: number }; hud: HTMLElement; /** Gets the read-only handle the browser checks use. */ alMontar?: (api: Record<string, unknown>) => void }) {
  const { dardos, view, hud } = o;
  if (!document.getElementById("dardos-css")) { const st = document.createElement("style"); st.id = "dardos-css"; st.textContent = CSS; document.head.appendChild(st); }
  ligar(hud, "aria-label", "Darts", "Dardos");
  hud.addEventListener("pointerdown", (e) => e.stopPropagation()); // not a joystick touch, nor a camera drag
  hud.innerHTML = /* static markup, no data in it: every text below goes in with textContent */ `<div class="cabeza"><span class="nombre"></span><span class="cuenta"></span></div>
    <div class="mesa"><div class="tablero"><canvas class="diana" width="680" height="680" ></canvas></div>
      <div class="guia" hidden><canvas class="barra" width="80" height="680" role="img" ></canvas><div class="rotulos"><span class="fuerte"></span><span class="medio"></span><span class="flojo"></span><p class="suelta" role="status" aria-live="assertive" hidden></p></div></div></div>
    <p class="resultado" role="status" aria-live="polite"></p>
    <p class="pista lb-nota"></p><p class="marcador lb-nota"></p>`;
  const controles = botonera(...["unirse", "ar", "reiniciar", "salir"].map((clase) => {
    const b = boton("", { tipo: clase === "unirse" ? "primario" : undefined });
    b.classList.add(clase); b.hidden = clase !== "salir"; return b;
  }));
  controles.classList.add("botones"); hud.querySelector(".marcador")!.before(controles);
  hud.tabIndex = -1;
  hud.addEventListener("keydown", ev => { if (teclaDeBoton(ev)) ev.stopPropagation(); });
  const $ = <T extends HTMLElement>(s: string) => hud.querySelector(s) as T;
  // the markup above carries no text (it is built once): every label is bound so it flips with the language
  ligar($("canvas.diana"), "aria-label", "Dartboard: aim and throw", "Diana: apunta y lanza");
  ligar($("canvas.barra"), "aria-label", "Strength bar: release between the marks", "Barra de fuerza: suelta entre las marcas");
  ligar($(".fuerte"), "textContent", "TOO HARD ↑", "FUERTE ↑"); ligar($(".medio"), "textContent", "PERFECT", "PERFECTO"); ligar($(".flojo"), "textContent", "TOO SOFT ↓", "FLOJO ↓");
  ligar($(".unirse"), "textContent", "Play from here", "Jugar desde aquí");
  ligar($(".salir"), "textContent", esTactil() ? "Leave" : "Leave (Esc)", esTactil() ? "Salir" : "Salir (Esc)");
  const canvas = $<HTMLCanvasElement>("canvas.diana"), barraC = $<HTMLCanvasElement>("canvas.barra"), bctx = barraC.getContext("2d")!, guia = $<HTMLDivElement>(".guia"), tablero = $<HTMLDivElement>(".tablero"), ctx = canvas.getContext("2d")!;
  const fondo = document.createElement("canvas"); fondo.width = fondo.height = canvas.width; pintarDiana(fondo.getContext("2d")!, fondo.width);
  const PX = canvas.width;
  const tactil = esTactil();
  // PC: the bar beside the board (28 css px, the board's height); a phone has none (the flick's speed is the strength)
  hud.classList.toggle("pc", !tactil); guia.hidden = tactil;
  const pista = $<HTMLParagraphElement>(".pista");
  ligar(pista, "textContent", tactil
    ? "Flick up on the board. Faster means harder."
    : "Aim with the mouse, arrows or WASD (Shift to fine-tune). Hold the mouse button or Space. Release between the marks.", tactil
    ? "Desliza el dedo hacia arriba en la diana. Más rápido, más fuerza."
    : "Apunta con el ratón, las flechas o WASD (Mayús para afinar). Mantén pulsado el ratón o Espacio. Suelta entre las marcas.");
  /** The bar's canvas row for a strength p (0-1), as a fraction of its height from the bottom: the same maths draws the marks and places the words. */
  const BORDE = 6, fraccion = (p: number) => (BORDE + p * (barraC.height - 2 * BORDE)) / barraC.height;
  const rotulos = $<HTMLDivElement>(".rotulos"), medio = $<HTMLSpanElement>(".rotulos .medio"), etiqueta = $<HTMLParagraphElement>("p.suelta");
  medio.style.bottom = `${fraccion(FUERZA_IDEAL) * 100}%`;

  // ---- aim and power ----
  let aim = { x: 0, y: 0.3 }, cargando = false, desde = 0, potencia = 0, abierto = false, sitioVisto = "";
  let viaCarga: Via = "raton"; // how the charge in progress was started (mouse press / Space): it sets the window the server judges
  let toque: { id: number; muestras: { t: number; y: number; cx: number; cy: number }[] } | null = null;
  let arJuego: DianaAR | null = null;
  let puntosVistos = -1; // the last dart whose score popped on the wall
  let ultimoFlick: { alturasPorSegundo: number; muestras: number; ms: number } | null = null;
  /** The last release: where the bar was, its word, where you aimed, and (when the server answers) where the dart landed. */
  type Suelto = { p: number; via: Via; tipo: Suelta; t: number; apuntado: { x: number; y: number }; cae: { x: number; y: number; t: number } | null };
  let suelto: Suelto | null = null;
  let ampSuelta = VAIVEN_REPOSO, tSuelta = 0; // the sway's amplitude at the last release, and when (it eases back to rest)
  const t0 = performance.now();
  /** The time of an input event: its own stamp (when the hand did it), not the moment a busy page got to read it. Same clock as performance.now(). */
  const marca = (ev: Event): number => (ev.timeStamp > 0 && ev.timeStamp <= performance.now() + 50 ? ev.timeStamp : performance.now());
  const numeroDardo = () => Math.min(DARDOS_TURNO, dardos.estado().dardos + 1);
  const amplitud = (ahora: number) => (cargando ? amplitudVaiven((ahora - desde) / 1000) : amplitudTrasSoltar(ampSuelta, (ahora - tSuelta) / 1000));
  /** Where the dart would go at time `ahora` (ms): the aim plus the hand's sway (a PC only; the pattern is the dart's number's). */
  const apuntadoEn = (ahora: number) => { if (tactil) return { x: aim.x, y: aim.y }; const v = vaivenDe((ahora - t0) / 1000, numeroDardo(), amplitud(ahora)); return { x: aim.x + v.x, y: aim.y + v.y }; };
  const apuntado = () => apuntadoEn(performance.now());
  /** The bar's value from the clock (never from the last drawn frame: a slow phone draws few). */
  const potenciaAhora = () => (cargando ? potenciaDe((performance.now() - desde) / 1000) : potencia);
  const sitioActual = (): Sitio | undefined => { const e = dardos.estado(); return dardos.sitios().find((s) => s.id === (e.sitio || sitioVisto)) ?? dardos.sitios()[0]; };
  const turnoPropio = () => {
    const d = dardos.duelo();
    return dardos.tirando() && puedeLanzar(d, !!d?.yo && d.sitio === dardos.estado().sitio);
  };
  const lanzar = (x: number, y: number, f: number, via: Via) => {
    const s = sitioActual(); if (!s) return;
    sitioVisto = s.id;
    const r = dardos.lanzar(x, y, f, s.id, via);
    if (!r.ok) $<HTMLParagraphElement>(".resultado").textContent = r.why;
    return r;
  };
  const deCanvas = (ev: PointerEvent) => { const b = canvas.getBoundingClientRect(); return { cx: ((ev.clientX - b.left) / b.width) * PX, cy: ((ev.clientY - b.top) / b.height) * PX, alto: b.height }; };
  /** Start charging the bar (mouse press or Space), at the event's own time. */
  const cargar = (ev: Event, via: Via) => { if (cargando) return; cargando = true; desde = marca(ev); viaCarga = via; potencia = 0; suelto = null; etiqueta.hidden = true; rotulos.classList.remove("con-suelta"); };
  /** Let go: the strength is read at the event's own time; the word, the ghost mark and the aim ring show; the dart goes. */
  const soltar = (ev: Event) => {
    const ahora = marca(ev), p = apuntadoEn(ahora), via = viaCarga;
    const f = Math.round(potenciaDe((ahora - desde) / 1000) * 1000) / 1000;
    ampSuelta = amplitud(ahora); tSuelta = ahora; cargando = false; potencia = f;
    const tipo = etiquetaSuelta(f, ZONA_FUERZA[via]);
    suelto = { p: f, via, tipo, t: performance.now(), apuntado: p, cae: null };
    etiqueta.textContent = tx(({ perfecto: "PERFECT", casi: "CLOSE", flojo: "SOFT ↓", fuerte: "HARD ↑" })[tipo.clase], tipo.etiqueta);
    etiqueta.className = `suelta ${tipo.clase}`; etiqueta.style.bottom = `clamp(1em, ${fraccion(f) * 100}%, 100% - 1em)`; etiqueta.hidden = false; rotulos.classList.add("con-suelta");
    return lanzar(p.x, p.y, f, via);
  };

  tablero.addEventListener("pointermove", (ev) => {
    if (ev.pointerType === "mouse" || ev.pointerType === "pen") { const p = deCanvas(ev); const [x, y] = pixelACara(p.cx, p.cy, PX); aim = { x, y }; }
    else if (toque && ev.pointerId === toque.id) {
      // every raw sample with its own time (a slow frame coalesces moves: the flick's speed must not depend on the fps)
      let x = 0, y = 0;
      for (const c of (ev.getCoalescedEvents?.() ?? []).concat(ev.getCoalescedEvents?.().length ? [] : [ev])) {
        const p = deCanvas(c); [x, y] = pixelACara(p.cx, p.cy - (DEDO_PX * PX) / p.alto, PX);
        toque.muestras.push({ t: c.timeStamp, y: c.clientY, cx: x, cy: y });
      }
      while (toque.muestras.length > 60) toque.muestras.shift();
      if (toque.muestras.length < 3) aim = { x, y };
      else { const m = toque.muestras; const dy = m[m.length - 1].y - m[Math.max(0, m.length - 4)].y; if (dy > -4) aim = { x, y }; } // the crosshair follows the finger, not the flick
    }
  });
  tablero.addEventListener("pointerdown", (ev) => {
    ev.preventDefault(); try { tablero.setPointerCapture?.(ev.pointerId); } catch { /* a synthetic pointer */ }
    if (ev.pointerType === "touch") {
      const p = deCanvas(ev); const [x, y] = pixelACara(p.cx, p.cy - (DEDO_PX * PX) / p.alto, PX);
      aim = { x, y }; toque = { id: ev.pointerId, muestras: [{ t: ev.timeStamp, y: ev.clientY, cx: x, cy: y }] };
    } else if (ev.button === 0) cargar(ev, "raton");
  });
  const alSoltar = (ev: PointerEvent) => {
    if (ev.pointerType === "touch") {
      if (!toque || ev.pointerId !== toque.id) return;
      const m = toque.muestras, ahora = ev.timeStamp; toque = null;
      // the flick = the last ~110 ms before letting go (at least the previous sample, when the moves were sparse)
      let i = m.findIndex((s) => ahora - s.t <= 110); if (i < 0) i = m.length - 1; if (i === m.length - 1 && i > 0) i--;
      const a = m[i], b = m[m.length - 1];
      const dt = Math.max(16, ahora - a.t) / 1000;
      const alto = canvas.getBoundingClientRect().height || 1;
      const arriba = (a.y - (ev.clientY || b.y)) / alto / dt; // canvas heights per second, upward
      ultimoFlick = { alturasPorSegundo: Math.round(arriba * 100) / 100, muestras: m.length, ms: Math.round(ahora - a.t) };
      if (arriba < FLICK_MIN) return; // a tap, a slow slide or a slide down: not a throw
      lanzar(a.cx, a.cy, fuerzaDeFlick(arriba), "tactil"); // aim = where the flick began
    } else if (cargando && viaCarga === "raton") soltar(ev);
  };
  tablero.addEventListener("pointerup", alSoltar);
  tablero.addEventListener("pointercancel", () => { cargando = false; toque = null; });
  teclado.escuchar({ id: "dardos", capa: RANGO.panel + 2, captura: true, tarde: true, pulsar: (ev) => {
    if (!abierto || enActividades() || ev.ctrlKey || ev.metaKey || ev.altKey || teclaDeBoton(ev)) return;
    const dir = TECLAS_APUNTAR[ev.code] ?? TECLAS_APUNTAR[ev.key];
    if ((ev.key === "r" || ev.key === "R") && view.ar.jugando) arJuego?.reiniciar?.();
    else if (!turnoPropio()) return;
    else if (dir) { const d = ev.shiftKey ? PASO_FINO : PASO; aim = { x: aim.x + dir[0] * d, y: aim.y + dir[1] * d }; }
    else if (ev.code === "Space") { if (!ev.repeat) cargar(ev, "teclado"); }
    else return;
    ev.preventDefault(); return true;
  }, alPerderFoco: () => { cargando = false; toque = null; }, soltar: (ev) => { if (abierto && !enActividades() && ev.code === "Space" && cargando && viaCarga === "teclado") { soltar(ev); ev.preventDefault(); ev.stopPropagation(); } } });
  const salir = (): Res => {
    if (dardos.tirando() || duelo.enPartida()) {
      const r = dardos.salir();
      if (!r.ok) { $(".resultado").textContent = r.why; return r; }
    }
    cerrar(); return { ok: true };
  };
  $<HTMLButtonElement>(".salir").onclick = salir;
  capa({ id: "dardos", rango: RANGO.panel + 2, abierta: () => abierto && !enActividades(), cerrar: salir, el: () => hud });
  controles.append(accesoActividad("dardos", {
    puede: turnoPropio, cargar, soltar: e => cargando ? soltar(e) : undefined, cancelar: () => { cargando = false; },
    potencia: potenciaAhora, ideal: FUERZA_IDEAL, salir, duelo: () => lineaDuelo(dardos.duelo(), sitioActual()?.rondas ?? 3, "pagina"),
  }));

  const duelo = montarDuelo({ dardos, plaza: view.dardos, entity: () => o.session.entity, hud, fijarSitio: (id) => { sitioVisto = id; }, avisar: (t) => { $<HTMLParagraphElement>(".resultado").textContent = t; }, alTerminar: () => { if (abierto && !lobby && !dardos.tirando() && !view.ar.jugando) cerrar(); } });

  // ---- AR: the board on your real wall ----
  const botonAR = $<HTMLButtonElement>(".ar");
  let arSoportado = false;
  void view.arSupported().then((ok) => { arSoportado = ok; botonAR.hidden = !ok; });
  /** The AR button says what it does NOW (leave AR / hang the board): repainted whenever the session starts or ends, not only on the next state change. */
  // on the wall: every dart back on the table (the same as the button on the table; key R)
  const botonReiniciar = $<HTMLButtonElement>(".reiniciar");
  ligar(botonReiniciar, "textContent", "Darts back to the table (R)", "Dardos a la mesa (R)");
  botonReiniciar.onclick = () => arJuego?.reiniciar?.();
  const pintarBotonAR = (): void => { botonReiniciar.hidden = !view.ar.jugando; botonAR.textContent = view.ar.jugando ? tx("Leave AR", "Salir de AR") : tx("On your wall (AR)", "En tu pared (AR)"); };
  /** The options of the wall board: the button and the table build the SAME game from here (duel layer, sounds, guide, throw). */
  const opcionesAR = () => {
    if (lobby) duelo.preferir(lobby); // the board of the lobby is the one the wall joins
    const base = duelo.opcionesAR({ alLanzar: (x, y, f) => lanzar(x, y, f, "ar") });
    // the XR session's `end` (the button, the headset's own menu, the time limit): the game's `fin()` runs → the button is repainted at once
    const envolver = (j: DianaAR): DianaAR => { const w = base.envolver(j); const x: DianaAR = { ...w, fin() { w.fin(); if (arJuego === x) arJuego = null; pintarBotonAR(); pintarTexto(); } }; return x; };
    // the hand holding a dart on the wall shows no ray (it pointed nowhere useful; the throw is the arm's, not the ray's)
    view.manos?.ocupar?.("dardos-ar", (l) => { const e = view.ar.jugando ? arJuego?.estado() : null; return !!e?.enMano && e.enMano === (l === "izq" ? "left" : "right"); });
    return { ...base, envolver, zona: ZONA_FUERZA.ar, idioma: idiomaActivo, alBoton: (abajo: boolean) => sonar(abajo ? "boton-clac" : "boton-clac-arriba", { gain: 0.9 }, 120), guiaVista, alGuia: (n: number, saltada?: boolean) => { if (n >= PASOS_GUIA.length) marcarGuiaVista(); sonar(saltada ? "ui-cerrar" : n === 0 ? "ui-abrir" : n >= PASOS_GUIA.length ? "ui-logro" : "ui-confirmar", { gain: 0.9 }, 150); }, alPie: () => sonar("dardo-ar-impacto", { gain: 1, tono: 0.7 }, 200), tiro: (g: GestoAR) => { const t = tiroDeGesto(g, (s) => { $<HTMLParagraphElement>(".resultado").textContent = s; }); sonar(t ? "dardo-ar-lanzar" : "coger-soltar", { gain: t ? 0.9 : 0.5 }, 80); return t; } };
  };
  botonAR.onclick = async () => {
    if (view.ar.jugando) { await view.ar.exit(); pintarBotonAR(); return; }
    arJuego = await view.dardosAR(opcionesAR());
    pintarBotonAR();
    if (arJuego) arJuego.clavados(dardos.clavados(sitioActual()?.id));
  };
  // AR10: the table hangs the board with its own hit: the duel is joined by the board's `alColocar` (the server decides who may sit)
  registrarDardosMesa({
    apta: () => (arSoportado || view.ar.jugando) && !arJuego && !!elegirSitioAR(dardos.sitios(), lobby),
    crear: (hit, cam) => {
      const op = opcionesAR(), j = op.envolver(crearDianaAR(op)); // one set of options: one duel wrapper
      const r = j.colocarEn?.(hit, cam);
      if (!r?.ok) { j.fin(); return null; }
      arJuego = j; pintarBotonAR(); j.clavados(dardos.clavados(sitioActual()?.id));
      return j;
    },
  });

  // ---- the lobby (R4): a remote board opened from the chip, before sitting down ----
  let lobby: string | null = null, avisoBase = "";
  const yoPos = (): { x: number; z: number } | null => { const s = o.session as unknown as { selfPosition?: (n: number) => { x: number; z: number } | null }; try { return s.selfPosition?.(1) ?? null; } catch { return null; } };
  const botonUnirse = $<HTMLButtonElement>(".unirse");
  botonUnirse.onclick = () => {
    const s = lobby ? dardos.sitios().find((x) => x.id === lobby) : undefined; if (!s) return;
    sitioVisto = s.id; avisoBase = dardos.estado().aviso;
    const r = dardos.jugar(s.id, estaLejos(s, yoPos()) ? "lejos" : "sitio");
    if (!r.ok) $<HTMLParagraphElement>(".resultado").textContent = r.why;
  };
  /** Leave the lobby once I sit at that board (my duel is there, or my turn started). */
  const sentado = (): boolean => { const d = dardos.duelo(); return !!lobby && (dardos.tirando() || (!!d && d.yo && !d.fin && d.sitio === lobby)); };
  function pintarLobby(): void {
    const empieza = sentado();
    if (empieza) { lobby = null; requestAnimationFrame(dibujar); }
    hud.classList.toggle("lobby", !!lobby);
    botonUnirse.hidden = !lobby;
    const turno = turnoPropio();
    pista.hidden = !turno;
    tablero.inert = !turno;
    if (!turno) { cargando = false; toque = null; }
    if (empieza && !tactil) hud.focus({ preventScroll: true });
    if (!lobby) return;
    const s = dardos.sitios().find((x) => x.id === lobby), e = dardos.estado();
    const est = s ? estadoEntrada(s) : null;
    $<HTMLSpanElement>(".nombre").textContent = s?.nombre ?? tx("Darts", "Dardos");
    $<HTMLSpanElement>(".cuenta").textContent = est?.texto ?? tx("this dartboard is gone", "esta diana ya no está");
    $<HTMLParagraphElement>(".resultado").textContent = e.aviso && e.aviso !== avisoBase ? e.aviso
      : !s ? tx("That dartboard is no longer in the world.", "Esa diana ya no está en el mundo.") : !est?.libre ? tx("No room right now: wait for the game to end.", "Ahora no hay sitio: espera a que acabe la partida.") : arSoportado ? tx("Play here or hang the board on your wall (AR).", "Juega aquí o cuelga la diana en tu pared (AR).") : tx("You can throw from here without walking to the board.", "Puedes lanzar desde aquí sin acercarte a la diana.");
    botonUnirse.disabled = !est?.libre;
    pintarBotonAR();
  }
  /** The chip was pressed: open this view on that board, in its lobby (the camera stays: the board is far away). */
  function abrirLobby(id: string): void {
    sitioVisto = id; lobby = id; avisoBase = dardos.estado().aviso; duelo.preferir(id);
    abrir(false); pintarLobby(); entrada.refrescar();
  }
  const entrada = montarEntrada({ dardos, yo: yoPos, abrir: abrirLobby, ocupado: () => abierto || dardos.tirando() || duelo.enPartida() || view.ar.state !== "off" || view.vr.active });

  // ---- drawing ----
  // Resolve the page palette once, never during a frame. Only the flat HUD uses these colours.
  const estilo = getComputedStyle(hud);
  const color = (nombre: string) => estilo.getPropertyValue(`--n-${nombre}`).trim();
  const tinta = color("texto"), papel = color("sup"), borde = color("borde"), linea = color("linea"), hecho = color("hecho"), exceso = color("grana");
  /** The notches mark the target even without colour. */
  function dibujarBarra(ahora: number): void {
    const W = barraC.width, H = barraC.height, x0 = 12, ancho = W - 24; // 28 css px of track in a 40 css px canvas: the notches live in the margin
    const y = (p: number) => H - fraccion(p) * H; // the same row the words use
    const zona = ZONA_FUERZA[cargando ? viaCarga : suelto?.via ?? "raton"], zlo = FUERZA_IDEAL - zona, zhi = FUERZA_IDEAL + zona;
    bctx.clearRect(0, 0, W, H);
    bctx.fillStyle = papel; bctx.fillRect(x0, 0, ancho, H); bctx.strokeStyle = borde; bctx.lineWidth = 2; bctx.strokeRect(x0 + 1, 1, ancho - 2, H - 2);
    const nivel = cargando ? potencia : suelto && ahora - suelto.t < SUELTA_MS ? suelto.p : 0;
    const franja = (a: number, b: number, color: string) => { if (b <= a) return; bctx.fillStyle = color; bctx.fillRect(x0 + 8, y(b), ancho - 16, y(a) - y(b)); };
    franja(0, Math.min(nivel, zlo), tinta); franja(zhi, nivel, exceso);
    const dentro = cargando && nivel >= zlo - 1e-9 && nivel <= zhi + 1e-9;
    const yt = y(zhi), alto = y(zlo) - y(zhi);
    bctx.fillStyle = dentro ? hecho : linea; bctx.fillRect(x0 + 2, yt, ancho - 4, alto);
    bctx.strokeStyle = tinta; bctx.lineWidth = 4; bctx.strokeRect(x0 + 2, yt, ancho - 4, alto);
    bctx.fillStyle = tinta; const ym = y(FUERZA_IDEAL);
    bctx.beginPath(); bctx.moveTo(0, ym - 10); bctx.lineTo(x0 - 1, ym); bctx.lineTo(0, ym + 10); bctx.closePath(); bctx.fill();
    bctx.beginPath(); bctx.moveTo(W, ym - 10); bctx.lineTo(W - x0 + 1, ym); bctx.lineTo(W, ym + 10); bctx.closePath(); bctx.fill();
    if (cargando) { bctx.fillStyle = papel; bctx.fillRect(x0 - 2, y(nivel) - 2, ancho + 4, 4); } // the level now
    if (suelto && ahora - suelto.t < SUELTA_MS) { // the ghost: where you let go
      bctx.globalAlpha = Math.min(1, (SUELTA_MS - (ahora - suelto.t)) / 250);
      bctx.fillStyle = tinta; bctx.fillRect(x0 - 10, y(suelto.p) - 8, ancho + 20, 16); bctx.fillStyle = papel; bctx.fillRect(x0 - 8, y(suelto.p) - 5, ancho + 16, 10);
      bctx.globalAlpha = 1;
    }
  }
  function dibujar(): void {
    if (!abierto) return;
    requestAnimationFrame(dibujar);
    const ahora = performance.now();
    if (cargando) potencia = potenciaAhora();
    ctx.clearRect(0, 0, PX, PX); ctx.drawImage(fondo, 0, 0);
    const s = sitioActual();
    for (const d of dardos.clavados(s?.id)) {
      const [cx, cy] = caraAPixel(d.x, d.y, PX); if (Math.hypot(d.x, d.y) > PINTADA * 1.05) continue;
      const mio = d.quien === o.session.entity, col = mio ? papel : borde;
      ctx.strokeStyle = col; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + 20, cy + 28); ctx.stroke();
      ctx.fillStyle = col; ctx.strokeStyle = papel; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(cx, cy, 14, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      if (mio) { ctx.fillStyle = tinta; ctx.font = "bold 18px system-ui, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(String(d.numero), cx, cy + 1); } // 1-2-3 of the visit
    }
    // where you aimed (ring) and where the dart landed (a line to it): after the release, ATERRIZAJE_MS from the landing
    if (suelto) {
      suelto.cae ??= (() => { const u = dardos.estado().ultimo; return u && u.quien === o.session.entity && u.cuando >= suelto!.t ? { x: u.x, y: u.y, t: ahora } : null; })();
      if (ahora - (suelto.cae?.t ?? suelto.t) < ATERRIZAJE_MS && ahora - suelto.t < 2 * ATERRIZAJE_MS) {
        const [ax, ay] = caraAPixel(suelto.apuntado.x, suelto.apuntado.y, PX);
        ctx.lineWidth = 3;
        if (suelto.cae) { const [bx, by] = caraAPixel(suelto.cae.x, suelto.cae.y, PX); ctx.setLineDash([8, 6]); ctx.strokeStyle = tinta; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke(); ctx.strokeStyle = papel; ctx.lineWidth = 3; ctx.stroke(); ctx.setLineDash([]); }
        ctx.strokeStyle = tinta; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(ax, ay, 20, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = papel; ctx.lineWidth = 3; ctx.stroke();
      }
    }
    // crosshair (with the sway on a PC; above the finger on a phone): a dark stroke under the white one, so it reads on the cream rings too
    if (!tactil || toque) {
      const p = apuntado(); const [cx, cy] = caraAPixel(p.x, p.y, PX);
      ctx.beginPath(); ctx.arc(cx, cy, 14, 0, Math.PI * 2);
      ctx.moveTo(cx - 24, cy); ctx.lineTo(cx - 6, cy); ctx.moveTo(cx + 6, cy); ctx.lineTo(cx + 24, cy); ctx.moveTo(cx, cy - 24); ctx.lineTo(cx, cy - 6); ctx.moveTo(cx, cy + 6); ctx.lineTo(cx, cy + 24);
      ctx.strokeStyle = tinta; ctx.lineWidth = 7; ctx.stroke(); ctx.strokeStyle = papel; ctx.lineWidth = 3; ctx.stroke();
    }
    if (!tactil) { dibujarBarra(ahora); if (suelto && ahora - suelto.t >= SUELTA_MS && !etiqueta.hidden) { etiqueta.hidden = true; rotulos.classList.remove("con-suelta"); } }
  }

  // ---- HUD text ----
  let cierre: ReturnType<typeof setTimeout> | null = null;
  function abrir(girar = true): void {
    if (cierre) { clearTimeout(cierre); cierre = null; }
    if (abierto) return;
    abierto = true; hud.hidden = false; hud.scrollTop = 0;
    if (!tactil && !view.ar.jugando && !view.vr.active && (document.activeElement === document.body || lobby)) hud.focus({ preventScroll: true });
    if (!lobby) requestAnimationFrame(dibujar);
    // the camera turns to look at the board from behind you (the 3D darts land where you can see them); far from it (a remote join) it stays
    const s = sitioActual(), l = s && girar && !estaLejos(s, yoPos()) && view.dardos.linea(s.id), cam = (view as { cam?: { yaw(): number; girar(d: number): void } }).cam;
    if (l && cam && !view.ar.jugando) { const d = l.rumbo - Math.PI - cam.yaw(); cam.girar(Math.atan2(Math.sin(d), Math.cos(d))); }
  }
  function cerrar(): void {
    const volver = abierto && hud.contains(document.activeElement);
    abierto = false; lobby = null; hud.classList.remove("lobby"); botonUnirse.hidden = true; hud.hidden = true;
    cargando = false; toque = null; suelto = null; etiqueta.hidden = true; rotulos.classList.remove("con-suelta");
    entrada.refrescar();
    if (volver) Array.from(entrada.caja.querySelectorAll("button")).find(b => b.dataset.sitio === sitioVisto && !b.disabled)?.focus();
  }
  function pintarTexto(): void {
    const e = dardos.estado(), s = sitioActual();
    $<HTMLSpanElement>(".nombre").textContent = s?.nombre ?? tx("Darts", "Dardos");
    $<HTMLSpanElement>(".cuenta").textContent = e.sitio ? tx(`Dart ${Math.min(3, e.dardos + 1)}/3 · ${e.tirada} pts`, `Dardo ${Math.min(3, e.dardos + 1)}/3 · ${e.tirada} pts`) : e.fin ? tx(`Round: ${e.fin.puntos} pts`, `Tirada: ${e.fin.puntos} pts`) : "";
    const res = $<HTMLParagraphElement>(".resultado");
    const u = e.sitio && !e.dardos ? null : e.ultimo;
    if (e.aviso && (!u || performance.now() - u.cuando > 300)) { res.textContent = e.aviso; res.className = "resultado"; }
    else if (u) { res.textContent = u.texto; res.className = `resultado${u.anillo === "dobleBull" ? " diana" : u.anillo === "triple" ? " triple" : u.anillo === "doble" ? " doble" : u.puntos >= 40 ? " alto" : ""}`; }
    else { res.textContent = ""; res.className = "resultado"; }
    const m = e.marcador;
    $<HTMLParagraphElement>(".marcador").textContent = m.dardos ? tx(`${m.dardos} darts · ${m.puntos} pts · best round ${m.mejorTirada} · best dart ${m.mejorDardo}${m.dianas ? ` · bullseyes: ${m.dianas}` : ""}`, `${m.dardos} dardos · ${m.puntos} pts · mejor tirada ${m.mejorTirada} · mejor dardo ${m.mejorDardo}${m.dianas ? ` · dianas: ${m.dianas}` : ""}`) : "";
    pintarBotonAR();
    pintarLobby();
  }
  dardos.alCambiar((que) => {
    if (que === "sitios") { view.dardos.sitios(dardos.sitios()); duelo.sitiosCambiaron(); pintarLobby(); }
    if (que === "duelo") { duelo.cambio(); pintarLobby(); }
    if (que === "clavados") { view.dardos.clavados(dardos.clavados()); arJuego?.clavados(dardos.clavados(sitioActual()?.id)); }
    if (que === "estado") {
      const e = dardos.estado();
      // on the wall: each new dart of yours pops its score out of the board where it landed
      if (e.ultimo && e.ultimo.cuando !== puntosVistos && view.ar.jugando) { puntosVistos = e.ultimo.cuando; arJuego?.puntos?.(e.ultimo.puntos ? `${e.ultimo.texto}` : tx("Miss", "Fuera"), e.ultimo.x, e.ultimo.y, e.ultimo.anillo); sonar("dardo-ar-impacto", { gain: 0.8 }, 80); }
      if (e.sitio) { sitioVisto = e.sitio; abrir(); }
      else if (e.fin && abierto && !view.ar.jugando) { if (!cierre) cierre = setTimeout(() => { cierre = null; if (!dardos.tirando() && !duelo.enPartida()) cerrar(); }, RESULTADO_MS); }
      pintarTexto();
      // the machine's display over the wall board: this round, the dart you are on and your score so far
      if (arJuego && view.ar.jugando) { const m = e.marcador;
        arJuego.marcador?.([e.sitio ? tx(`Round ${e.tirada}`, `Tirada ${e.tirada}`) : e.fin ? tx(`Round: ${e.fin.puntos}`, `Tirada: ${e.fin.puntos}`) : "DARDOS",
          e.sitio ? tx(`You · dart ${Math.min(3, e.dardos + 1)}/3 · total ${m.puntos}`, `Tú · dardo ${Math.min(3, e.dardos + 1)}/3 · total ${m.puntos}`) : tx(`You · total ${m.puntos}`, `Tú · total ${m.puntos}`),
          m.dardos ? tx(`best round ${m.mejorTirada} · best dart ${m.mejorDardo}`, `mejor tirada ${m.mejorTirada} · mejor dardo ${m.mejorDardo}`) : ""].filter(Boolean)); }
    }
  });
  view.dardos.sitios(dardos.sitios()); view.dardos.clavados(dardos.clavados());
  hud.hidden = true;
  // VR: throw with the hand (dardos-vr.ts). Only a headset-capable device fetches it, after start, never before requestSession.
  let vrApi: unknown = null;
  void view.vrSupported().then((ok) => ok ? import("./dardos-vr.ts") : null).then((m) => m && m.montarDardosVR({ dardos, view: view as never, yo: () => o.session.entity })).then((a) => { vrApi = a; }).catch((e) => console.warn(`[dardos] VR: ${(e as Error)?.message ?? e}`));
  const api = {
    abierto: () => abierto, apuntar: (x: number, y: number) => { aim = { x, y }; }, apuntado, potencia: () => potenciaAhora(), cargando: () => cargando, zona: () => ZONA_FUERZA[cargando ? viaCarga : "raton"], suelto: () => suelto && { p: suelto.p, via: suelto.via, etiqueta: suelto.tipo.etiqueta, apuntado: suelto.apuntado, cae: suelto.cae && { x: suelto.cae.x, y: suelto.cae.y } },
    ar: () => arJuego?.estado() ?? null, duelo: () => duelo.vista(), flick: () => ultimoFlick, abrir, cerrar, vr: () => vrApi,
    unirse: () => ({ entradas: entrada.lista(), visibles: [...entrada.caja.querySelectorAll("button")].map((b) => b.textContent), oculto: entrada.caja.hidden, lobby }),
  };
  o.alMontar?.(api);
  return api;
}
