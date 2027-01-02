// inactividad (H1 sleeping worlds): the world closes ONE person's connection after MOTOR_INACTIVO_MIN minutes (default 30) without real activity,
// and tells that person alone, one minute before, so a gesture can stop it. This file is the clock; what counts as activity is decided where the
// messages arrive (instance: a step, a jump, or a heartbeat saying the page saw a gesture; never a heartbeat, a ping, a neutral input or an AI).
// It keeps no names and no history: for each person only «which activity the notice was sent for».

/** Minutes of silence before a person's connection is closed; the environment variable MOTOR_INACTIVO_MIN (and the `inactivoMin` option) can change it; 0 = never. */
export const INACTIVO_MIN_DEFECTO = 30;
/** How long before the close the person is told (a world with a very short limit, as in tests, tells them halfway). */
export const AVISO_INACTIVO_MS = 60_000;

/** The limit in ms from what an operator wrote (minutes; fractions allowed so tests can be quick; 0 = off). Missing, negative or unreadable = the default. */
export function limiteInactivoMs(valor: string | number | undefined | null): number {
  const n = typeof valor === "number" ? valor : typeof valor === "string" && valor.trim() !== "" ? Number(valor) : NaN;
  const min = Number.isFinite(n) && n >= 0 ? n : INACTIVO_MIN_DEFECTO;
  return Math.round(min * 60_000);
}

export type PersonaActiva = { entity: number; ultima: number };
export type AccionesInactividad = { avisar: { entity: number; segundos: number }[]; cancelar: number[]; cerrar: number[] };

/** The clock. `barrer(ahora, personas)` is called a few times a second with every judged person's last real activity (same clock as `ahora`) and answers
 * who to warn (once), whose warning to cancel (they acted since), and who to close (once while the close is in flight). A person who disappears from
 * `personas` is forgotten; the same entity number turning up with a different last activity is a different person, judged from scratch. */
export function crearVigiaInactividad(o: { limiteMs: number; avisoMs?: number }) {
  const limite = o.limiteMs;
  const aviso = Math.min(o.avisoMs ?? AVISO_INACTIVO_MS, limite / 2);
  const avisados = new Map<number, number>(); // entity -> the `ultima` the notice was sent for
  const cerrados = new Map<number, number>(); // entity -> the `ultima` it was closed for
  return {
    limiteMs: limite,
    avisoMs: aviso,
    barrer(ahora: number, personas: readonly PersonaActiva[]): AccionesInactividad {
      const out: AccionesInactividad = { avisar: [], cancelar: [], cerrar: [] };
      if (!(limite > 0)) return out;
      const vivos = new Set<number>();
      for (const p of personas) {
        vivos.add(p.entity);
        const vistoCierre = cerrados.get(p.entity);
        if (vistoCierre !== undefined) { if (vistoCierre === p.ultima) continue; cerrados.delete(p.entity); } // closing; a new person on the same number starts over
        const quieto = ahora - p.ultima, avisadoPara = avisados.get(p.entity);
        if (quieto >= limite) { avisados.delete(p.entity); cerrados.set(p.entity, p.ultima); out.cerrar.push(p.entity); continue; }
        if (avisadoPara !== undefined && avisadoPara !== p.ultima) { avisados.delete(p.entity); out.cancelar.push(p.entity); } // they acted since the notice
        if (quieto >= limite - aviso && !avisados.has(p.entity)) { avisados.set(p.entity, p.ultima); out.avisar.push({ entity: p.entity, segundos: Math.max(1, Math.ceil((limite - quieto) / 1000)) }); }
      }
      for (const e of [...avisados.keys()]) if (!vivos.has(e)) avisados.delete(e);
      for (const e of [...cerrados.keys()]) if (!vivos.has(e)) cerrados.delete(e);
      return out;
    },
  };
}
