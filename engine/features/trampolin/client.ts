// trampolin — client part (PZ1). It only draws: a low flat slab where each pad is (`view.place`, the house block, CC0: no new asset, no
// new render code, nothing drawn until a pad exists) and keeps the «Jump pads» switch of the Features window. The launch is the server's: a
// page that stepped on a pad moves only when the simulation says so. Reduced motion: the slab stands still anyway (no pulse, no flash).
import { clientPart } from "../../packages/feature/src/index.ts";
import type { ClientApi, ClientPart, Msg, PlacedObject } from "../../packages/feature/src/index.ts";
import { trampolin as decl } from "./feature.ts";
import { tx } from "../../packages/feature/src/idioma.ts";

/** The house block (features/objetos/biblioteca.json «bloque», CC0), flattened into a slab. */
export const MODELO_LOSA = "32fce59977a24c3c15eb40084c700c1537e59853747f92ce1d01c6fd65958588";
export const GROSOR_M = 0.12;
type Res = { ok: true } | { ok: false; why: string };
const sinFuncion = (): Res => ({ ok: false, why: tx("the trampolin feature is not on this server", "la función trampolín no está en este servidor") });

/** The slab of a pad: its top 4 cm above the pad's surface (it is only drawn, nothing to trip on), its width is its diameter. Pure. */
export const losa = (v: { x: number; y: number; z: number; radio: number }): PlacedObject => ({
  model: MODELO_LOSA, x: v.x, y: v.y + 0.04 - GROSOR_M / 2, z: v.z, rx: 0, ry: 0, rz: 0, sx: v.radio * 2, sy: GROSOR_M, sz: v.radio * 2, animate: false,
});

export function crearCliente() {
  let A: ClientApi | null = null;
  let encendido = false;
  const estado = { puede: false, ultimoRechazo: "" };
  const oyentes = new Set<(id: string) => void>();
  const plataformas = () => (A ? A.state.keys().map((k) => ({ id: k, ...(A!.state.get(k) as Msg) })) : []);
  const interruptor = {
    estado,
    activa: (): boolean => encendido,
    poner: (activa: boolean): Res => (A ? A.send("encender", { activa }) : sinFuncion()),
  };
  const parte: ClientPart = clientPart(decl, (api) => {
    A = api;
    api.state.onChange((key, v) => {
      api.view.place?.(`trampolin:${key}`, v && v.losa !== false ? losa({ x: Number(v.x), y: Number(v.y), z: Number(v.z), radio: Number(v.radio) }) : null);
      for (const fn of oyentes) fn(key);
    });
    api.on("permiso", (m) => { estado.puede = m.encender === true; });
    api.on("rechazado", (m) => { estado.ultimoRechazo = String(m.motivo); });
    api.on("encendido", (m) => { encendido = m.activa === true; });
  });
  return { parts: [parte], trampolin: { plataformas, interruptor, alCambiar: (fn: (id: string) => void) => { oyentes.add(fn); return () => oyentes.delete(fn); } } };
}

const pagina = crearCliente();
export const trampolin = pagina.trampolin;
export const interruptor = pagina.trampolin.interruptor;
export default pagina.parts[0];
