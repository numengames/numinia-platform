// The page's HUD: the parts that stay on screen while you play. main.ts mounts each one in place, with the context it names.
import type { ClientSession } from "../../packages/client/src/index.ts";
import type { createView } from "../../packages/render/src/index.ts";
import { hex } from "../../packages/core/src/index.ts";
import { referenceRecording, replayFingerprint } from "../../packages/sim/src/index.ts";
import { BARRIDO_MS, VigiaServidor } from "../../packages/client/src/vigia-servidor.ts"; // t_9cb3f636: the page notices the server went silent
import { cadaVisible } from "../../packages/client/src/cada-visible.ts";
import { tx, alCambiarIdioma } from "../../packages/feature/src/idioma.ts";
import { pintarEnfria, pintarEnfriaHueco } from "./accion-enfria.ts";
import { alPrimerCuadro } from "./primer-cuadro.ts";
import { pintarDatos, type Trozo } from "./hud-datos.ts";
import { icono } from "./iconos.ts";
import { marcarSalidaPropia } from "./menu-juego-puerta.ts";
import { teclas } from "./teclas.ts";

type Vista = Awaited<ReturnType<typeof createView>>;
type OpcionesBarra = Parameters<typeof import("./barra-huecos.ts").montarBarra>[0];

// ---- pure logic, no DOM (tested in test/hud-montaje-logica.test.ts) ----

export type Huella = { browser: number; server: number; ms: number; done: boolean };

export type EstadoHud = {
  backend: string; fps: number; bateria: boolean; escala: number;
  nombre: string | undefined; entity: number; visibles: number; rttMs: number; corrections: number; probe: Huella;
};

const ping = (rttMs: number): string => (rttMs < 0 ? "—" : rttMs + " ms");

/** The lines of the statistics block, top to bottom; the last one is the fingerprint. */
export function filasHud(e: EstadoHud): Trozo[][] {
  const { probe } = e;
  const det: Trozo[] = !probe.done ? ["calculando…"]
    : probe.browser === probe.server ? [{ b: `${hex(probe.browser)} = ${hex(probe.server)} ✓` }, ` (${probe.ms} ms)`]
    : [`${hex(probe.browser)} ≠ ${hex(probe.server)} ✗`];
  // Mobile UI audit: each line is its own block (before, a single 4-line <pre> ran off
  // the screen at 390 px — "white-space: pre" never wraps — leaving it cut off behind the minimap).
  // Each .linea clips with "…" instead of overflowing; the browser=server fingerprint (debugging, not
  // essential for playing) is hidden on narrow or touch screens via CSS (.detalle).
  const bateria = e.bateria ? tx(" · battery mode", " · modo batería") : "", resolucion = e.escala < 1 ? tx(` · resolution ${Math.round(e.escala * 100)} %`, ` · resolución ${Math.round(e.escala * 100)} %`) : "";
  const rotuloTu = tx("You", "Tú"), rotuloVista = tx("connected in view", "conectados a la vista"), rotuloCorr = tx("corrections of your prediction", "correcciones de tu predicción"), rotuloHuella = tx("Fingerprint browser = server", "Huella navegador = servidor");
  return [
    ["Render: ", { b: e.backend }, ` · ${e.fps} fps${bateria}${resolucion}`],
    [`${rotuloTu}: ${e.nombre ?? "…"} (avatar ${e.entity}) · ${rotuloVista}: ${e.visibles + 1}`],
    [`Ping: ${ping(e.rttMs)} · ${rotuloCorr}: ${e.corrections}`],
    [`${rotuloHuella}: `, ...det],
  ];
}

/** The headset panel's summary line: frames, people in view and ping. */
export function resumenPanelVR(fps: number, visibles: number, rttMs: number): string {
  return `${fps} fps · ${visibles + 1} conectados · ping ${ping(rttMs)}`;
}

export type Punto = { x: number; y: number; z: number };

/** The nearest person that is not hidden; without `yo` (not joined yet) the first one. null = nobody to stand beside. */
export function personaMasCercana(personas: Iterable<Record<string, unknown>>, yo: { x: number; z: number } | null): Punto | null {
  let mejor: Punto | null = null, d2 = Infinity;
  for (const v of personas) {
    if (v.oculto === true) continue; // a hidden person does not anchor the quest card
    const x = Number(v.x), z = Number(v.z), d = yo ? (x - yo.x) ** 2 + (z - yo.z) ** 2 : 0;
    if (d < d2) { d2 = d; mejor = { x, y: Number(v.y ?? 0), z }; }
  }
  return mejor;
}

// ---- the determinism probe: replay the reference run in this browser and compare with the server's number ----
export type Referencia = { seed: number; ticks: number; n: number; hash: number };

/** `referencia` is read when the probe runs (the welcome has arrived by then). */
export function crearSonda(referencia: () => Referencia): { probe: Huella; runProbe: () => void } {
  const probe = { browser: -1, server: -1, ms: 0, done: false };
  const runProbe = () => {
    const ref = referencia();
    const t0 = performance.now();
    probe.browser = replayFingerprint(referenceRecording(ref.seed, ref.ticks, ref.n));
    probe.ms = Math.round(performance.now() - t0);
    probe.server = ref.hash; probe.done = true;
  };
  return { probe, runProbe };
}

// ---- what mounts on the page ----
export type ContextoBarra = {
  session: ClientSession;
  acts: ReturnType<ClientSession["features"]["actions"]>;
  inv: OpcionesBarra["inv"];
  movil: boolean;
  /** Is a conversation open? It owns the digits. */
  dialogo(): unknown;
  /** The world took this action's button off the screen. */
  oculta: NonNullable<OpcionesBarra["oculta"]>;
};

/** The action bar's repaint and cooldown timers start now; the bar of numbered slots when `montarHuecos` is called. */
export function montarBarraAcciones(c: ContextoBarra): { montarHuecos(): void; repintar(): void } {
  // the bar of numbered slots (apps/plaza/barra-huecos.ts, its own chunk: it is read after the first frame, so the start bundle keeps its size). A slot whose action is not possible now (`Action.disponible`) shows dim; the shared state's version says when to ask again
  let barraHuecos: import("./barra-huecos.ts").BarraMontada | null = null;
  let versionAcciones = -1;
  const refrescarAcciones = (): void => {
    const v = c.session.features.stateVersion;
    if (v === versionAcciones) return;
    versionAcciones = v;
    barraHuecos?.pintar();
  };
  const repintar = (): void => { versionAcciones = -1; refrescarAcciones(); };
  cadaVisible(refrescarAcciones, 250);
  // the cooldown of an action (the dash): its slot and the phone's thumb button shade and count down; nothing runs while all are ready
  const pintarEnfrias = (): void => {
    barraHuecos?.enfriar();
    const toque = document.getElementById("impulso-toque");
    const a = c.acts.find((x) => x.id === "impulso" && x.restante);
    if (toque && a) pintarEnfria(toque, a.restante?.() ?? 0, a.label, (s) => tx(`recharging ${s} s`, `recargando ${s} s`));
    const toqueV = document.getElementById("voltereta-toque"); // DSH2: the roll's thumb button counts down the same way
    const v = c.acts.find((x) => x.id === "voltereta" && x.restante);
    if (toqueV && v) pintarEnfria(toqueV, v.restante?.() ?? 0, v.label, (s) => tx(`recharging ${s} s`, `recargando ${s} s`));
  };
  cadaVisible(pintarEnfrias, 100);
  // U3 + BAR1: the bar (bottom centre; on a phone its own corner) holds ten numbered slots (five on a phone): an action or a Bag object each, the person's own, kept on the server. Their keys: 1…0 (Shift: the second row)
  const montarHuecos = (): void => {
    import("./barra-huecos.ts").then((m) => {
      const raiz = document.createElement("div"); raiz.id = "barra-huecos";
      (c.movil ? document.body : document.getElementById("acciones")!).appendChild(raiz);
      barraHuecos = m.montarBarra({ raiz, acts: c.acts, inv: c.inv, teclas, movil: c.movil,
        libre: () => !document.body.classList.contains("construyendo") && !document.body.classList.contains("rueda-abierta") && !document.body.classList.contains("modo-foto") && !c.dialogo(), // building, the gestures wheel, a photo and a conversation own the digits
        oculta: c.oculta, enfria: pintarEnfriaHueco });
      repintar();
    }).catch((e) => console.warn(`[barra] no se pudo montar la barra de acciones: ${(e as Error)?.message ?? e}`)); // i18n-ok: developer log
  };
  return { montarHuecos, repintar };
}

export type ContextoEstadisticas = {
  hud: HTMLElement;
  session: ClientSession;
  view: Vista;
  probe: Huella;
  /** The idle notice for the headset panel (null = none, or not watching yet). */
  inactividad(): { lineaVR(): string | null } | null;
  lineasPanel(): string[];
  lineasMedidor(): string[];
};

/** The statistics block and, in a headset, its panel: returns the draw the display loop calls. */
export function crearDibujoHud(c: ContextoEstadisticas): (fps: number) => void {
  const { hud, session, view } = c;
  return (fps) => {
    const s = session.stats;
    if (!hud.hidden) pintarDatos(hud, filasHud({ // U23: statistics are off by default; a hidden block is not rewritten twice a second
      backend: view.backend, fps, bateria: view.power.battery, escala: view.power.scale,
      nombre: session.who?.nombre, entity: session.entity, visibles: s.visible, rttMs: s.rttMs, corrections: s.corrections, probe: c.probe,
    }));
    const inactividad = c.inactividad();
    if (view.vr.active) view.vr.setPanel([...(inactividad?.lineaVR() ? [inactividad.lineaVR()!] : []), ...c.lineasPanel(), resumenPanelVR(fps, s.visible, s.rttMs), ...c.lineasMedidor()]); // J10: the quest first; H1: the idle notice goes first of all
  };
}

/** 11-11: the quest card stays beside the person who gives the quests (the nearest person of the world), never over a panel. */
export function montarTarjetaMision({ session, view }: { session: ClientSession; view: Vista }): void {
  const card = document.getElementById("mision-ahora")!;
  const quien = (): { x: number; y: number } | null => {
    const yo = session.entity >= 0 ? session.selfPosition(1) : null;
    const mejor = personaMasCercana(session.features.stateOf("pnj").values(), yo);
    return mejor ? view.puntoEnPantalla(mejor.x, mejor.y + 1.7, mejor.z) : null;
  };
  alPrimerCuadro(() => import("./anclar.ts").then(({ anclar }) => { // there is nobody to stand beside before the first frame
    const a = anclar(card, quien, () => !card.hidden);
    new MutationObserver(() => { if (!card.hidden) a.seguir(); }).observe(card, { attributes: true, attributeFilter: ["hidden"] });
    if (!card.hidden) a.seguir();
  }));
}

/** The name of the «You» button says the key in effect (Yours or Default), in both languages, so the language switch keeps it (keymap v1). */
export function montarRotuloTu(boton: HTMLElement): void {
  const rotularTu = (): void => {
    const k = teclas.etiqueta("ficha"), en = k ? `You (${k})` : "You", es = k ? `Tú (${k})` : "Tú", ahora = document.documentElement.lang === "es" ? es : en; // i18n-ok: both languages are stored side by side (data-en/data-es) so the language switch keeps the key
    for (const a of ["title", "aria-label"]) { boton.setAttribute(`data-en-${a}`, en); boton.setAttribute(`data-es-${a}`, es); boton.setAttribute(a, ahora); }
  };
  rotularTu(); teclas.alCambiar(rotularTu);
}

/** N1: full screen — a real button where the browser can do it (not iPhone), hidden while XR presents. */
export function montarBotonPantallaCompleta(view: Vista): void {
  const pantalla = document.getElementById("pantalla") as HTMLButtonElement;
  if (!document.fullscreenEnabled) return;
  const pintar = () => {
    const oculto = view.vr.active || view.ar.state !== "off", texto = document.fullscreenElement ? tx("Exit full screen", "Salir de pantalla completa") : tx("Full screen", "Pantalla completa");
    if (pantalla.hidden !== oculto) pantalla.hidden = oculto;
    if (pantalla.title !== texto) { pantalla.title = texto; pantalla.innerHTML = `${icono(document.fullscreenElement ? "corners-in" : "corners-out")}<span class="solo-lector">${texto}</span>`; } // U11: an icon; ux2-barra: an entry of «Menú»
  };
  pantalla.addEventListener("pointerdown", (e) => e.stopPropagation()); // not a joystick touch
  pantalla.classList.add("solo-icono");
  pantalla.onclick = () => { if (document.fullscreenElement) { marcarSalidaPropia(); void document.exitFullscreen().catch(() => {}); } else void document.documentElement.requestFullscreen().catch(() => {}); };
  addEventListener("fullscreenchange", pintar);
  cadaVisible(pintar, 1000);
  alCambiarIdioma(() => { pantalla.title = ""; pintar(); }); // the new language rewrites the label at once
}

// t_9cb3f636: the SERVER went silent (nothing received for ~1.5 s while the page is running and shown): say so in the world's connection
// notice (#mundo-lleno, role=alert) and take it away when traffic returns. The server itself waits 15 s before it lets go of a page, so
// a short stall heals by itself. When the socket does close, the page reconnects by itself (U1R, reconexion-ui.ts).
export function montarAvisoSilencio({ session, cerrada, reconectando }: { session: ClientSession; cerrada(): boolean; reconectando(): boolean }): void {
  const vigia = new VigiaServidor(performance.now());
  let visto = session.oidoEn, mostrado = false;
  setInterval(() => {
    if (cerrada() || session.entity < 0 || reconectando()) return; // U1R: a lost socket has its own notice
    const ahora = performance.now();
    if (session.oidoEn > visto) { visto = session.oidoEn; vigia.recibido(visto); }
    vigia.barrer(ahora, document.hidden);
    if (vigia.callado === mostrado) return;
    mostrado = vigia.callado;
    const aviso = document.getElementById("mundo-lleno")!;
    if (mostrado) { aviso.textContent = tx("No answer from the world… waiting for the connection to come back.", "Sin respuesta del mundo… esperando a que vuelva la conexión."); aviso.hidden = false; }
    else aviso.hidden = true;
  }, BARRIDO_MS);
}
