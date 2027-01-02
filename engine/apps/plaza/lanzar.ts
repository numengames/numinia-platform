// TIR1: throw what you carry (the floor things of features/cogibles). Loaded by main.ts the first time something is in your hand (nothing of
// this is needed before the first frame). The page only says HOW HARD and WHERE: the server clamps both, flies the thing and leaves it where it lands.
//   PC     hold the throw key (; by default) to charge (a ring grows, 1.2 s = full), release to throw toward where the camera looks; the action chip does a
//          medium throw; leaving the page, Escape or a panel opening cancels the charge.
//   phone  the «Throw» button of the action bar: a medium throw toward where the camera looks.
//   VR     open the grip (or pinch) while the hand moves (>= 1.2 m/s): the thing leaves in the direction of the hand, as hard as the hand moved.
//   agent  `__numinia.cogibles.lanzar(fuerza, {x, y, z})` or the catalog's `lanzar` intent.
import { RANGO, capa } from "./capas.ts";
import { teclado } from "./teclado.ts";
import type { Rumbo } from "../../features/cogibles/client.ts";
import { tx } from "../../packages/client/src/idioma.ts";
import { fuerzaDeMano } from "../../packages/render/src/mano-lanzamiento.ts";

export const CARGA_S = 1.2;       // holding the key this long = full force
export const FUERZA_TOQUE = 15;   // a tap on the key: a gentle toss
export const ARCO_RAD = 0.3;      // the camera looks along the ground, a throw rises a little (third person: relative to the default pitch)
export const CAMARA_PITCH_BASE = 0.31; // the third-person camera's default look-down (18°)
/** A hand must carry the thing this long (ms) before opening its grip can throw it: the grip that TOOK it is still being released. */
export const ESPERA_MANO_MS = 500;
/** LAN1: the move of throwing (features/gestos, the clip `lanzar`); the same one the capsules play (apps/plaza/capsulas.ts). */
export const GESTO_LANZAR = "lanzar";
/** LAN2: the clip's release frame (ms after it starts): the thing leaves the hand then, not at the key. Same number as the capsules' CARGA_MS. */
export const SUELTA_MS = 370;
const reducidoPagina = (): boolean => document.documentElement.classList.contains("menos-movimiento") || (typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches);

/** Where the camera aims, as a world vector: `yaw` 0 = along -z, + = turned left; `pitch` + = looking down. Pure. */
export function rumboDeCamara(yaw: number, pitch: number, primeraPersona: boolean): Rumbo {
  const p = Math.max(-1.2, Math.min(1.2, pitch)), e = (primeraPersona ? ARCO_RAD : CAMARA_PITCH_BASE + ARCO_RAD) - p;
  const c = Math.cos(e);
  return { x: -Math.sin(yaw) * c, y: Math.sin(e), z: -Math.cos(yaw) * c };
}
/** Charge 0-100 from how long the key was held (s). Pure. */
export const fuerzaDeCarga = (s: number): number => Math.round(FUERZA_TOQUE + (100 - FUERZA_TOQUE) * Math.max(0, Math.min(1, s / CARGA_S)));

type Cogibles = { mias(): string[]; lanzar(fuerza: number, rumbo: Rumbo, id?: string): { ok: boolean; why?: string }; apuntar: (() => Rumbo) | null; alCambiar(fn: (id: string) => void): () => void };
type Deps = {
  cogibles: Cogibles;
  cam: { yaw(): number; modo(): string; primeraPersona(): boolean; estado(): { pitch: number } };
  teclas: { es(e: KeyboardEvent, id: string): boolean };
  escribiendo: (e: Event) => boolean;
  manos?: { on(fn: (e: { tipo: string; vx?: number; vy?: number; vz?: number; rapidez?: number }) => void): unknown };
  vrActivo?: () => boolean;
  /** plays a move on this person's body (the over-arm throw, `GESTO_LANZAR`): the page's own `gestos.hacer`; without it the thing only flies */
  gesto?: (id: string) => unknown;
  nota?: (t: string) => void;
  reloj?: () => number;
};

export function montarLanzar(d: Deps): { cargando(): number } {
  const reloj = d.reloj ?? (() => performance.now());
  const rumbo = (): Rumbo => rumboDeCamara(d.cam.yaw(), d.cam.estado().pitch, d.cam.primeraPersona());
  d.cogibles.apuntar = rumbo;
  const decir = (r: { ok: boolean; why?: string }): void => { if (!r.ok && r.why) d.nota?.(r.why); };
  /** LAN1: every throw that went (the key, the action chip, the phone button, an agent: all end in `cogibles.lanzar`; never a hand in a headset) swings the character's arm over the shoulder; others see it through the server's notice of the move. */
  const brazo = (): void => { try { if (d.gesto) d.gesto(GESTO_LANZAR); } catch { /* the move is only the picture of the throw */ } };
  const lanzarSolo = d.cogibles.lanzar.bind(d.cogibles);
  /** LAN2: with the swing, the throw is SENT at the clip's release frame (the server decides as ever, just then: everyone sees the thing leave the hand with the arm). The answer is optimistic while the arm winds up; a refusal that comes then is said in a note. Without the swing (headset, reduced motion, no move) it goes at once, as before. */
  d.cogibles.lanzar = (fuerza, rumbo, id) => {
    if (!d.gesto || (d.vrActivo?.() ?? false) || reducidoPagina() || !d.cogibles.mias().length) { const r = lanzarSolo(fuerza, rumbo, id); if (r.ok && d.gesto && !(d.vrActivo?.() ?? false) && !reducidoPagina()) brazo(); return r; }
    const rum = { x: rumbo.x, y: rumbo.y, z: rumbo.z };
    brazo();
    setTimeout(() => { const r = lanzarSolo(fuerza, rum, id); if (!r.ok && r.why) d.nota?.(r.why); }, SUELTA_MS);
    return { ok: true };
  };
  // the ring: a progress bar that exists only while the key is held
  let aro: HTMLElement | null = null;
  const pintar = (f: number | null): void => {
    if (f === null) { aro?.remove(); aro = null; return; }
    if (!aro) {
      aro = document.createElement("div"); aro.id = "lanzar-carga"; aro.setAttribute("role", "progressbar"); aro.setAttribute("aria-valuemin", "0"); aro.setAttribute("aria-valuemax", "100");
      aro.setAttribute("aria-label", tx("Throw power", "Fuerza del lanzamiento"));
      aro.style.cssText = "position:fixed;left:50%;bottom:22%;width:160px;height:10px;margin-left:-80px;border:2px solid #fff;border-radius:6px;background:rgba(0,0,0,.45);z-index:30;pointer-events:none";
      const b = document.createElement("i"); b.style.cssText = "display:block;height:100%;background:#ffd95a;border-radius:3px"; aro.append(b); document.body.append(aro);
    }
    aro.setAttribute("aria-valuenow", String(f)); (aro.firstElementChild as HTMLElement).style.width = `${f}%`;
  };
  let desde = 0, raf = 0;
  const cancelar = (): void => { desde = 0; if (raf) cancelAnimationFrame(raf); raf = 0; pintar(null); };
  const tic = (): void => { if (!desde) return; pintar(fuerzaDeCarga((reloj() - desde) / 1000)); raf = requestAnimationFrame(tic); };
  const libre = (): boolean => d.cogibles.mias().length > 0 && d.cam.modo() === "juego" && !(d.vrActivo?.() ?? false);
  teclado.escuchar({
    id: "lanzar", capa: RANGO.tecla - 2, tarde: true,
    pulsar: (e) => {
      if (e.repeat || desde || e.ctrlKey || e.metaKey || e.altKey || d.escribiendo(e) || !d.teclas.es(e, "lanzar") || !libre()) return;
      desde = reloj(); tic();
    },
    soltar: (e) => {
      if (!desde || !d.teclas.es(e, "lanzar")) return;
      const f = fuerzaDeCarga((reloj() - desde) / 1000);
      cancelar();
      if (libre()) decir(d.cogibles.lanzar(f, rumbo()));
    },
    alPerderFoco: cancelar,
  });
  capa({ id: "lanzar", rango: RANGO.tecla - 2, pasajera: true, abierta: () => !!desde, cerrar: cancelar });
  addEventListener("visibilitychange", () => { if (document.hidden) cancelar(); });
  d.cogibles.alCambiar(() => { if (desde && !libre()) cancelar(); });
  // VR: the hand's velocity at the instant the grip opens
  let tomadaEn = 0, llevaba = false;
  d.cogibles.alCambiar(() => { const lleva = d.cogibles.mias().length > 0; if (lleva && !llevaba) tomadaEn = reloj(); llevaba = lleva; });
  d.manos?.on((e) => {
    if (e.tipo !== "lanzar" || !(d.vrActivo?.() ?? false) || !d.cogibles.mias().length || reloj() - tomadaEn < ESPERA_MANO_MS) return;
    decir(d.cogibles.lanzar(fuerzaDeMano(e.rapidez ?? 0), { x: e.vx ?? 0, y: e.vy ?? 0, z: e.vz ?? 0 }));
  });
  llevaba = d.cogibles.mias().length > 0; if (llevaba) tomadaEn = reloj(); // loaded by the take itself: the grip that took it is still closing
  return { cargando: () => (desde ? reloj() - desde : 0) };
}
