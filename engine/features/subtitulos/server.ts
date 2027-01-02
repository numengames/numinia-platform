// subtitulos — server part (V13 slice 2). `leer { si }` sets a flag in the voice relay (api.vozSubtitulos); every
// MIRAR_CADA_TICKS ticks, and only while someone reads or a notice is still showing, the server asks the relay how many
// readers each speaker's voice reached (api.vozLectores: the relay's own choice of who hears) and tells the speaker alone.
// The rule is `decidirAviso` (pure). Nothing about who reads whom leaves the relay; a page that never turns captions on
// costs the server nothing: the empty-set test below is the whole per-tick price.
import { serverPart } from "../../packages/feature/src/index.ts";
import type { ServerApi } from "../../packages/feature/src/index.ts";
import { MIRAR_CADA_TICKS, OLVIDO_TICKS, subtitulos } from "./feature.ts";

export type EstadoAviso = { leen: boolean; ultimoLector: number };
export type Aviso = { evento: "leen"; n: number } | { evento: "dejanDeLeer" } | null;

/** What to tell a speaker now. `n` = readers reached in the last two seconds, `ahora` = tick. Returns the next state and the notice (or null).
 *  First reader → «leen» (once); the readers go quiet → nothing for OLVIDO_TICKS, then «dejanDeLeer»; readers back before that → nothing (no repeat). */
export function decidirAviso(prev: EstadoAviso | undefined, n: number, ahora: number): { estado: EstadoAviso | null; aviso: Aviso } {
  const p = prev ?? { leen: false, ultimoLector: 0 };
  if (n > 0) return { estado: { leen: true, ultimoLector: ahora }, aviso: p.leen ? null : { evento: "leen", n: Math.min(255, n) } };
  if (p.leen && ahora - p.ultimoLector >= OLVIDO_TICKS) return { estado: null, aviso: { evento: "dejanDeLeer" } };
  return { estado: p.leen ? p : null, aviso: null };
}

export const crearSubtitulos = () => serverPart(subtitulos, (api: ServerApi) => {
  const leyentes = new Set<number>();            // people who said they read captions (entity); empty = the piece does nothing
  const avisados = new Map<number, EstadoAviso>(); // speakers who have been told (or are being told) someone reads them
  api.on("leer", (e, m) => {
    if (m.si === true) leyentes.add(e); else leyentes.delete(e);
    api.vozSubtitulos(e, m.si === true);
  });
  api.onJoin((e) => { api.emit("listo", {}, { to: e }); });
  api.onLeave((e) => { leyentes.delete(e); avisados.delete(e); });
  api.onTick((t) => {
    if (t % MIRAR_CADA_TICKS !== 0 || (!leyentes.size && !avisados.size)) return;
    for (const e of api.players()) {
      const r = decidirAviso(avisados.get(e), leyentes.size ? api.vozLectores(e) : 0, t);
      if (r.estado) avisados.set(e, r.estado); else avisados.delete(e);
      if (r.aviso?.evento === "leen") api.emit("leen", { n: r.aviso.n }, { to: e });
      else if (r.aviso?.evento === "dejanDeLeer") api.emit("dejanDeLeer", {}, { to: e });
    }
  });
});

export default crearSubtitulos();
