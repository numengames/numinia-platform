// pesca in AR on the page (PES2, loaded lazily the first time someone presses «Pescar en AR»): glue between the AR view
// (packages/render/src/piezas/pesca/pesca-ar.ts, which draws and reads the hands) and the fishing controller (features/pesca/client.ts,
// which asks the server; the server decides every bite and catch). The words and the pure maths are features/pesca/ar.ts.
//   enter  → the AR session starts (this must run inside the click that asked for it);
//   tap    → the pond is drawn where the ring shows on the real floor and the server is told «my private pond» (`estanqueAR`);
//   cast / reel / let go → the usual intents against the private pond's spot id (the server's `ar` event);
//   leave  → the private pond is taken back (the server also drops it if the page vanishes).
import { crearLectorCana } from "../../features/pesca/mano.ts";
import { lineaAR, ordenDePulsar, posaEstanque, puntoFlotador, RADIO_AR_M } from "../../features/pesca/ar.ts";
import type * as THREE from "three/webgpu";
import type { JuegoAR } from "../../packages/render/src/ar.ts";
import { crearPescaAR } from "../../packages/render/src/piezas/pesca/pesca-ar.ts";
import { idiomaActivo } from "../../packages/feature/src/idioma.ts";

type Res = { ok: true } | { ok: false; why: string };
type EstadoP = { fase: "nada" | "espera" | "mordisqueo" | "picada" | "pelea"; tension: number; progreso: number; arrancada: "no" | "aviso" | "si"; pez: string; ultimo: { pez: string; rareza: string; color?: string } | null; desde: number };
type PescaCtl = { estado(): Readonly<EstadoP>; lanzar(sitio?: string): Res; recoger(a: boolean): Res; pulsar(): Res; soltar(): Res;
  ar(): { disponible: boolean; activo: boolean; sitio: string; radio: number }; estanqueAR(activo: boolean): Res; capturas(): { quien: number; pez: string; rareza: string; color?: string; desde: number }[] };

export const reducido = (): boolean => document.documentElement.classList.contains("menos-movimiento") || (typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches);

type OpcionesPescaAR = import("../../packages/render/src/piezas/pesca/pesca-ar.ts").OpcionesPescaAR;
type PescaVista = import("../../packages/render/src/piezas/pesca/pesca-ar.ts").PescaAR;

/** The options both entrances share (the direct button and the table): same words, same intents, same clean-up. */
function opcionesPesca(pesca: PescaCtl, yo: () => number, ponerla?: () => void): OpcionesPescaAR {
  const o = { yo };
  let ultima: EstadoP["ultimo"] | null = null, capturaVista = 0;
  let pidioPonerla = false;
  return {
    radio: RADIO_AR_M,
    leer: () => {
      const e = pesca.estado();
      const mia = pesca.capturas().find((c) => c.quien === o.yo());
      if (mia && mia.desde !== capturaVista) { capturaVista = mia.desde; ultima = { pez: mia.pez, rareza: mia.rareza, color: mia.color }; }
      return { fase: e.fase, tension: e.tension, progreso: e.progreso, arrancada: e.arrancada, pez: e.pez, captura: ultima ? { pez: ultima.pez, color: ultima.color ?? "", rareza: ultima.rareza } : null };
    },
    texto: (colocado, porqueNo) => { const e = pesca.estado(), a = pesca.ar(); return lineaAR({ colocado, fase: e.fase, tension: e.tension, arrancada: e.arrancada, capturado: !!ultima && e.fase === "nada", porqueNo, apagada: !a.disponible }, idiomaActivo()); },
    posa: (hit, ojo, dir, sinHit, radio) => posaEstanque(hit, ojo, dir, sinHit, radio),
    flotador: (c, ojo, r) => puntoFlotador(c, ojo, r),
    orden: (f) => ordenDePulsar(f),
    accion: (que) => {
      const a = pesca.ar();
      if (que === "lanzar") { if (!a.activo || !a.sitio) { if (!pidioPonerla) { pidioPonerla = true; pesca.estanqueAR(true); } return; } ultima = null; pesca.lanzar(a.sitio); }
      else if (que === "recoger") pesca.recoger(true);
      else if (que === "soltar") pesca.recoger(false);
      else pesca.pulsar();
    },
    lector: () => crearLectorCana(),
    alColocar: () => { if (ponerla) { pidioPonerla = true; ponerla(); } else { pidioPonerla = true; pesca.estanqueAR(true); } },
    reducido,
    alFin: () => { pesca.recoger(false); if (pesca.estado().fase !== "nada") pesca.soltar(); pesca.estanqueAR(false); },
  };
}

/** How long the private pond may take to be confirmed by the server before the table is told to go back (ms). */
export const ESPERA_ESTANQUE_MS = 8000;

/** Table entrance (AR8): a JuegoAR already running that puts the pond exactly on the validated `hit` (no second tap, no offset) and asks
 *  the server for the PRIVATE pond only. `fallo(why)` is called once when the pond cannot open (no valid floor, refused, timed out, closed
 *  by the server): the caller then goes back to the table. `fin()` always leaves the fishing and the pond clean. Null if `hit` is no floor.
 *  No coordinate of the room leaves the page: the server only hears «my private pond». */
export function crearPescaMesa(pesca: PescaCtl, yo: () => number, hit: THREE.Matrix4, cam: THREE.Camera, fallo: (s: string) => void, radio = RADIO_AR_M): JuegoAR | null {
  return crearPescaMesaCon((o) => crearPescaAR(o), pesca, yo, hit, cam, fallo, ESPERA_ESTANQUE_MS, radio);
}

/** Same, with the drawing injected (tests drive it without a canvas). */
export function crearPescaMesaCon(fabrica: (o: OpcionesPescaAR) => PescaVista, pesca: PescaCtl, yo: () => number, hit: THREE.Matrix4, cam: THREE.Camera, fallo: (s: string) => void, esperaMs = ESPERA_ESTANQUE_MS, radio = RADIO_AR_M): JuegoAR | null {
  let pidio = false, abierto = false, muerto = false, espera = 0, acabado = false;
  let juego: PescaVista;
  const acabar = (): void => { // the ONE clean-up: the drawing's end hands the line and the pond back (opcionesPesca.alFin); never twice
    if (acabado) return; acabado = true; muerto = true;
    try { juego.fin(); } catch { /* the page is going back anyway */ }
  };
  const caer = (why: string): void => { // once: drop everything and tell the caller
    if (muerto) return;
    acabar(); pidio = false; fallo(why);
  };
  const ponerla = (): void => {
    if (pidio || muerto) return; // one pond only
    pidio = true;
    const r = pesca.estanqueAR(true);
    if (!r.ok) { pidio = false; caer(r.why); }
  };
  juego = fabrica({ ...opcionesPesca(pesca, yo, ponerla), radio });
  juego.superficie(hit, cam, false);
  const r = juego.colocarAhora(); // the exact validated point, as a tap would; it asks for the private pond through `ponerla`
  if (!r.ok) { acabar(); return null; }
  if (muerto) return null; // refused at once: already cleaned and reported, nothing stays mounted
  const quieto = (): boolean => muerto;
  return {
    root: juego.root,
    superficie: (h, c, s) => { if (!quieto() && abierto) juego.superficie(h, c, s); },
    pulsar: (ry, c) => { if (abierto && !quieto()) juego.pulsar(ry, c); }, // nothing happens until the server confirms
    soltar: (ry, c) => { if (abierto && !quieto()) juego.soltar(ry, c); },
    mandos: (m, t) => { if (abierto && !quieto()) juego.mandos?.(m, t); },
    update(dt, c) {
      if (quieto()) return;
      const a = pesca.ar();
      if (!abierto) {
        if (a.activo && a.sitio) abierto = true;
        else if (!a.disponible) { caer("apagada"); return; }
        else { espera += dt * 1000; if (espera >= esperaMs) { caer("sin-respuesta"); return; } }
      } else if (!a.activo) { caer("cerrado"); return; } // the server took the pond back
      juego.update(dt, c);
    },
    fin() { acabar(); },
  };
}
