// The movement wheel's façade: rueda.ts (ring, favourites, drawing) is not needed to draw the first frame, so it lands
// right after it. Until then this piece listens for the first press: the touch «Movimientos» button, G and the pad's Y.
// A tap of G waves at once; a key or Y still held when the chunk lands is handed over to the wheel, and one let go or
// cancelled opens nothing. G and Y never ask for the chunk early: they only retry it after a failed load. main.ts
// imports rueda.css so the stylesheet order is unchanged.
import { crearPuerta } from "./puerta.ts";
import { esTactil } from "./perfil-aparato.ts";
import { RANGO } from "./capas.ts";
import { teclas } from "./teclas.ts";
import { teclado } from "./teclado.ts";
import { escribiendo } from "./escribiendo.ts";
import { alMuestrear, mandos } from "./dueno-mando.ts";
import { leerPads } from "../../packages/render/src/mandos-leer.ts";
import { esToque } from "../../packages/client/src/rueda.ts";
import { ligar, tx } from "../../packages/feature/src/idioma.ts";

type Opciones = Parameters<typeof import("./rueda.ts").montarRueda>[0];
type Real = ReturnType<typeof import("./rueda.ts").montarRueda>;
const BOTON_Y = 3;
const PAGINA = { teclado, alMuestrear, mandos, leerPads, oir: (t: string, f: (e: PointerEvent) => void) => globalThis.addEventListener?.(t, f as EventListener, { passive: true }) };

export function montarRuedaPuerta(o: Opciones, cargar = async () => (await import("./rueda.ts")).montarRueda, tactil = esTactil(), pagina = PAGINA): Real {
  let boton: HTMLButtonElement | undefined;
  let quiere: "barra" | "clic" | false = false, fallo = false; // keep the entry point even if the first press beats the lazy load
  let g: { desde: number; x?: number; y?: number } | undefined, yDesde = 0, antes = false, x: number | undefined, y: number | undefined;
  const botonY = (pads: (Gamepad | null)[]): boolean => !!pads.find((p) => p?.connected)?.buttons[BOTON_Y]?.pressed;
  const construyendo = (): boolean => !!globalThis.document?.body?.classList.contains("construyendo"); // building: G moves things
  // both gate edges and a lost focus end here; a Y still down must be let go before it counts again
  const olvidar = (): void => { quiere = false; g = undefined; yDesde = 0; antes = botonY(pagina.leerPads()); };
  const puerta = crearPuerta<Real>(async () => {
    let montar: Awaited<ReturnType<typeof cargar>>;
    try { montar = await cargar(); } catch (e) {
      if (quiere || g || yDesde) o.aviso(tx("The moves could not load; try again", "Los movimientos no se han podido cargar; vuelve a probar"));
      fallo = true; olvidar(); throw e;
    }
    boton?.removeEventListener("pointerdown", alDedo); boton?.removeEventListener("click", alClic); boton?.removeEventListener("pointercancel", olvidar);
    const libre = o.puede(), sujetaY = botonY(pagina.leerPads()); // read again here: a release may not have been sampled yet
    const real = montar({ ...o, boton, pulsado: { g: libre && !construyendo() ? g : undefined, y: libre && sujetaY ? yDesde : 0, botonY: sujetaY } });
    if (quiere && libre) real.abrir(quiere);
    return real;
  }, "rueda");
  const pedir = (): void => { fallo = false; void puerta.cargarYa().catch(() => {}); };
  const abrir = (origen: "clic" | "barra" = "clic"): void => { const r = puerta.real(); if (r) return r.abrir(origen); if (!o.puede()) return; quiere = origen; pedir(); };
  const alDedo = (e: Event): void => { e.stopPropagation(); e.preventDefault(); abrir(); }; // not a joystick touch
  const alClic = (e: MouseEvent): void => { if (e.detail === 0) abrir(); }; // screen readers click
  if (tactil) {
    boton = document.createElement("button");
    boton.type = "button"; boton.id = "rueda-boton"; ligar(boton, "textContent", "Gestures", "Gestos");
    boton.addEventListener("pointerdown", alDedo); boton.addEventListener("click", alClic); boton.addEventListener("pointercancel", olvidar);
    document.getElementById("acciones")?.prepend(boton);
  }
  o.gestos.abrirRueda = () => abrir("barra"); // the real wheel takes it over when it lands
  // same id as the wheel's listener: registering that one replaces this one
  pagina.teclado.escuchar({ id: "rueda", capa: RANGO.tecla - 1, captura: true, propio: true, enCampo: true,
    alPerderFoco: () => { if (!puerta.real()) olvidar(); },
    pulsar: (e) => {
      if (e.repeat || e.ctrlKey || e.altKey || e.metaKey || !o.puede() || !teclas.es(e, "gestos") || escribiendo(e) || construyendo()) return;
      g = { desde: performance.now(), x, y };
      if (fallo) pedir();
    },
    soltar: (e) => {
      if (!g || !teclas.es(e, "gestos")) return;
      const { desde } = g; g = undefined;
      if (o.puede() && !escribiendo(e) && esToque(desde, performance.now())) { const r = o.gestos.hacer("saludar"); if (!r.ok) o.aviso(r.why); }
    } });
  pagina.oir("pointermove", (e) => { x = e.clientX; y = e.clientY; });
  pagina.alMuestrear(() => {
    if (puerta.real()) return;
    const ya = botonY(pagina.mandos("rueda"));
    if (!ya) yDesde = 0;
    else if (!antes && o.puede()) { yDesde = performance.now(); if (fallo) pedir(); }
    antes = ya;
  });
  return {
    abierta: () => puerta.real()?.abierta() ?? false,
    abrir,
    cerrar: () => { const r = puerta.real(); if (r) r.cerrar(); else olvidar(); },
    descartar: () => { const r = puerta.real(); if (r) r.descartar(); else olvidar(); },
    estado: () => puerta.real()?.estado() ?? { abierta: false, anillo: "favoritos", marcada: -1, favoritos: [], anillos: [] },
    irA: (k) => puerta.despues((r) => r.irA(k)),
    marcar: (i) => puerta.despues((r) => r.marcar(i)),
    alternarFavorito: () => puerta.despues((r) => r.alternarFavorito()),
  };
}
