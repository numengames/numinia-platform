// What makes one builder action one undo step: the send cadence of a drag (with the batch it shares) and deleting
// several things at once.
import type { Donde } from "../../packages/render/src/index.ts";
import { no } from "./constructor-puro.ts";
import type { Builder, Res, Vista } from "./constructor-tipos.ts";

const ENVIO_MS = 125;           // a drag sends `mover` at most 8 times a second,
const VIVO_MS = 500;            // and again every half second while held still (the server keeps one undo step per drag)

export function crearEnvio({ c, ed, decir }: { c: Pick<Builder, "transformar">; ed: Pick<Vista["editor"], "dondeEsta">; decir(t: string): void }) {
  // ---- sending: at most 8 moves a second while dragging, a heartbeat while held still, a final one on release ----
  let envio: { key: string; ultimo: number; pendiente: boolean; enviados: number; reloj: ReturnType<typeof setInterval> } | null = null;
  const enviarYa = (): Donde | null => {
    if (!envio) return null;
    const d = ed.dondeEsta(envio.key);
    if (d) { const r = c.transformar(envio.key, d, cola.lote); if (!r.ok) decir(no(r.why)); }
    envio.ultimo = performance.now(); envio.pendiente = false; envio.enviados++;
    return d;
  };
  const programar = (key: string): void => {
    if (envio && envio.key !== key) terminar();
    envio ??= { key, ultimo: -Infinity, pendiente: false, enviados: 0, reloj: setInterval(() => { if (envio && (envio.pendiente || performance.now() - envio.ultimo >= VIVO_MS)) enviarYa(); }, ENVIO_MS) }; // runs hidden: network, others see the thing move
    envio.pendiente = true;
    if (performance.now() - envio.ultimo >= ENVIO_MS) enviarYa();
  };
  /** The final move (if anything moved), and stop. Returns what was sent last. */
  const terminar = (): Donde | null => {
    if (!envio) return null;
    const d = enviarYa();
    clearInterval(envio.reloj); envio = null;
    return d;
  };
  const cola = {
    /** M22c: non-"" while dragging a multi-selection, so every send of this drag shares one undo step. */
    lote: "",
    programar,
    terminar,
    /** Stop with no final move (grab mode cancelled); true if something had already been sent. */
    descartar(): boolean {
      const hubo = !!envio && envio.enviados > 0;
      if (envio) { clearInterval(envio.reloj); envio = null; }
      return hubo;
    },
  };
  return cola;
}

/** M22c: delete the selection; with several, a shared `lote` joins them in a single undo step. */
export function borrarJuntos(c: Pick<Builder, "estado" | "borrar" | "borrarId" | "nuevoLote">): Res {
  const ids = c.estado.seleccionados;
  if (ids.length <= 1) return c.borrar();
  const lote = c.nuevoLote();
  let ultimo: Res = { ok: true };
  for (const id of ids) { const r = c.borrarId(id, lote); if (!r.ok) ultimo = r; }
  return ultimo.ok ? { ok: true } : ultimo;
}
