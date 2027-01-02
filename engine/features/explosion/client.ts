// explosion — client part (EFX4). It hears `explota` and hands it to the view (`view.efectos.explosion`): the picture, the pool and the
// shake for whoever is near are the view's (packages/render/src/explosion.ts, a lazy chunk). Without a view that can draw (a test, an
// agent) it only keeps the last one, and the event's sentence still reaches the live region: who cannot see, reads.
import { clientPart } from "../../packages/feature/src/index.ts";
import type { ClientPart } from "../../packages/feature/src/index.ts";
import { explosion } from "./feature.ts";

export type Explosion = { x: number; y: number; z: number; sitio: "suelo" | "aire"; tamano: number; texto: string };
export function crearCliente() {
  const estado = { ultima: null as Explosion | null, oidas: 0 };
  const part: ClientPart = clientPart(explosion, (api) => {
    api.on("explota", (m) => {
      const e: Explosion = { x: Number(m.x), y: Number(m.y), z: Number(m.z), sitio: m.sitio === "aire" ? "aire" : "suelo", tamano: Number(m.tamano) || 1, texto: String(m.texto ?? "") };
      estado.oidas++; estado.ultima = e;
      api.view.efectos?.explosion?.(e, e.sitio, e.tamano);
    });
  });
  return { part, estado };
}
const cliente = crearCliente();
/** What this page heard (for checks and agents): the last blast and how many. */
export const explosiones = cliente.estado;
export default cliente.part;
