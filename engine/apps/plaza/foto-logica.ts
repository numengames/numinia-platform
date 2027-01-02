// foto-logica: what the photo mode works out without touching the page: the camera's pose and its pace, the picture's scale, date and
// name line, and the guide that leads whoever opened a photo's link to its place. foto.ts hands over what each one needs.
import { rumboHacia, type Sitio } from "./foto-nucleo.ts";
import { tx } from "../../packages/feature/src/idioma.ts";

type Punto = { x: number; y: number; z: number };
/** P10: where the camera was and which way it looked (features/misiones/foto.ts `PoseFoto`). */
export type PoseDeFoto = { x: number; y: number; z: number; fx: number; fy: number; fz: number; fov: number; aspecto: number };
export type Camara = { fov: number; aspect: number; updateWorldMatrix(padres: boolean, hijos: boolean): void; matrixWorld: { elements: ArrayLike<number> } };

/** P10: the pose of the engine's camera as it is now (what the picture just drawn saw); null when the view has no camera. */
export function poseDeCamara(c: Camara | undefined): PoseDeFoto | null {
  if (!c) return null;
  c.updateWorldMatrix(true, false);
  const m = c.matrixWorld.elements, l = Math.hypot(m[8], m[9], m[10]); // a camera looks along its -z
  return l > 0 ? { x: m[12], y: m[13], z: m[14], fx: -m[8] / l, fy: -m[9] / l, fz: -m[10] / l, fov: c.fov, aspecto: c.aspect } : null;
}

/** The pixel ratio a picture is drawn at: the screen's, up to 2×, never past `maxLado` px on its longest side. */
export const escalaDeCaptura = (w: number, h: number, dpr: number, maxLado: number): number => Math.max(0.5, Math.min(2, dpr || 1, maxLado / Math.max(w, h)));

/** Nothing came out (a browser that does not hand the frame over): one pixel in 997 is read. */
export function vacia(px: Uint8ClampedArray): boolean {
  for (let i = 0; i < px.length; i += 4 * 997) if (px[i + 3] !== 0 && (px[i] | px[i + 1] | px[i + 2]) !== 0) return false;
  return true;
}

export const MUEVE: Record<string, [number, number, number]> = {
  KeyW: [0, 1, 0], ArrowUp: [0, 1, 0], KeyS: [0, -1, 0], ArrowDown: [0, -1, 0], KeyA: [-1, 0, 0], ArrowLeft: [-1, 0, 0], KeyD: [1, 0, 0], ArrowRight: [1, 0, 0], KeyQ: [0, 0, -1], KeyE: [0, 0, 1],
};
/** The sum of the held keys: sideways, forward and up. */
export function rumboDeTeclas(sujetas: Iterable<string>): { d: number; a: number; h: number } {
  let d = 0, a = 0, h = 0;
  for (const k of sujetas) { const v = MUEVE[k]; d += v[0]; a += v[1]; h += v[2]; }
  return { d, a, h };
}

export function fecha(d: Date, idioma: string): string {
  const m = (idioma === "es" ? ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"] : ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"])[d.getMonth()];
  return `${d.getDate()} ${m} ${d.getFullYear()}`;
}
/** `t`, or its longest start that fits in `max` px with an ellipsis. */
export function recortar(ctx: { measureText(t: string): { width: number } }, t: string, max: number): string {
  if (ctx.measureText(t).width <= max) return t;
  let s = t;
  while (s.length > 1 && ctx.measureText(`${s}…`).width > max) s = s.slice(0, -1);
  return `${s}…`;
}

const LLEGADA_M = 3; // a photo's place this close = you are there

export type EstadoGuia = "esperando" | "apareciendo" | "en-camino" | "llegado" | "ninguna";
export type ContextoGuia = {
  yo(): Punto | null;
  aparecer?: { puede(): boolean | null; pedir(s: Sitio): void };
  mapa?: { marcarDestino?(m: { id: string; nombre: string; x: number; z: number }): void };
  view: { waypoint?(x: number, z: number, text: string): number; cam: { mirarHacia(yaw: number, pitch?: number): void } };
  decir(texto: string): void;
};
/** A photo's link opened: lead to the place, then look the way the photo looked. `paso` is one look around; it calls `parar` on arrival. */
export function crearGuia(guia: Sitio | null, o: ContextoGuia) {
  let guiaEstado: EstadoGuia = guia ? "esperando" : "ninguna", vueltas = 0, pedida = false;
  return {
    estado: (): EstadoGuia => guiaEstado,
    paso(parar: () => void): void {
      const yo = o.yo();
      if (!yo || !guia) return;
      vueltas++;
      // N16: a world that allows it puts you at the photo's place (the light takes you there); else, or if it found no
      // room there, the waypoint leads you. The world's answer may come a moment after the welcome: wait up to ~2 s.
      if (guiaEstado === "esperando" && o.aparecer && !pedida) {
        const p = o.aparecer.puede();
        if (p === null && vueltas < 5) return;
        if (p) { guiaEstado = "apareciendo"; vueltas = 0; pedida = true; o.aparecer.pedir(guia); o.decir(tx("Someone sent you a photo of this world: you appear where it was taken.", "Te han pasado una foto de este mundo: apareces donde se hizo.")); return; }
      }
      if (guiaEstado === "apareciendo" && Math.hypot(yo.x - guia.x, yo.z - guia.z) > LLEGADA_M) {
        if (vueltas < 10) return; // ~4 s: the light takes 0.6 s; more = the server found no room
        guiaEstado = "esperando";
      }
      if (guiaEstado === "esperando") {
        guiaEstado = "en-camino";
        if (o.mapa?.marcarDestino) o.mapa.marcarDestino({ id: "foto", nombre: tx("the photo's place", "el sitio de la foto"), x: guia.x, z: guia.z }); else o.view.waypoint?.(guia.x, guia.z, tx("The photo was taken here", "Aquí se hizo la foto"));
        o.view.cam.mirarHacia(rumboHacia(yo.x, yo.z, guia.x, guia.z));
        o.decir(tx("Someone sent you a photo of this world: follow the light to where it was taken.", "Te han pasado una foto de este mundo: sigue la luz hasta el sitio donde se hizo."));
      }
      if (Math.hypot(yo.x - guia.x, yo.z - guia.z) <= LLEGADA_M) {
        guiaEstado = "llegado"; parar();
        o.view.cam.mirarHacia(guia.yaw, guia.pitch);
        o.decir(tx("You are where the photo was taken.", "Estás donde se hizo la foto."));
      }
    },
  };
}
