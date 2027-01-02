// misiones — did this person really walk, run, jump, dash or climb? The server looks at what it applied itself: the command it took from
// the person (`api.mando`) AND what the body did with it. Being somewhere proves nothing, and neither does being moved: a teleport, a blast,
// a lift or a jump pad shifts the body without the command, so none of them counts. Kept in memory, only for who has such a step to do now.
import type { ServerApi } from "../../packages/feature/src/index.ts";
import type { ACCIONES_MOVIMIENTO } from "./formato.ts";

export type AccionMovimiento = (typeof ACCIONES_MOVIMIENTO)[number];
/** Metres walked on one's own feet, and metres run in one go, that count as having done it. */
export const CAMINA_M = 8, CORRE_M = 12;
/** One tick moving this far (m) is not a step of ours; a jump's first tick rises at least SUBE_M; an air jump rises AIRE_M more than the tick before. */
const TICK_M = 1.5, SUBE_M = 0.25, AIRE_M = 0.05;
/** A jump press may fire up to this many ticks later (the simulation's jump buffer); a dash or a pad moves the body for EMPUJE_TICKS; a run survives a gap this short. */
const PULSA_TICKS = 3, EMPUJE_TICKS = 12, HUECO_TICKS = 3;

type Cuerpo = { x: number; y: number; z: number; dy: number; suelo: boolean; camina: number; corre: number; hueco: number; pulsa: number; empuje: number; despega: boolean; arco: boolean };
type Api = Pick<ServerApi, "position" | "mando" | "enSuelo" | "impulsos" | "trepas" | "lanzamientos">;

export function crearMovimiento(api: Api, visto: (e: number, accion: AccionMovimiento) => void) {
  const cuerpos = new Map<number, Cuerpo>();
  const paso = (e: number, t: number): void => {
    const m = api.mando(e), p = api.position(e);
    if (!m || !p) return; // no command applied this tick: the body did not step
    const suelo = api.enSuelo(e), c = cuerpos.get(e);
    if (!c) { cuerpos.set(e, { ...p, dy: 0, suelo, camina: 0, corre: 0, hueco: 0, pulsa: -1e9, empuje: -1e9, despega: false, arco: false }); return; }
    const dx = p.x - c.x, dy = p.y - c.y, dz = p.z - c.z, d = Math.hypot(dx, dz), antes = c.suelo, dyAntes = c.dy;
    const ajeno = d >= TICK_M || Math.abs(dy) >= TICK_M || t <= c.empuje;
    c.x = p.x; c.y = p.y; c.z = p.z; c.dy = ajeno ? 0 : dy; c.suelo = suelo;
    if (m.salta) c.pulsa = t;
    if (ajeno) { c.despega = c.arco = false; c.corre = 0; return; }
    const hechas: AccionMovimiento[] = [];
    // up: a recent press and the body leaving the floor; counted once gravity slows the rise (flying keeps its speed, a jump does not)
    const pulsado = t - c.pulsa <= PULSA_TICKS;
    if (c.despega) { c.despega = false; if (dy < dyAntes) { c.arco = true; hechas.push("salta"); } }
    else if (antes && !suelo && dy >= SUBE_M && pulsado) c.despega = true;
    else if (c.arco && !antes && !suelo && pulsado && dy - dyAntes >= AIRE_M) { c.arco = false; hechas.push("doble_salto"); }
    if (suelo) c.arco = false;
    // along the floor: the body goes where the stick says
    const palanca = Math.hypot(m.x, m.z), anda = antes && suelo && d > 0 && palanca >= 0.2 && dx * m.x + dz * m.z >= 0.5 * d * palanca;
    if (anda && m.corre) { c.hueco = 0; if ((c.corre += d) >= CORRE_M) { c.corre = 0; hechas.push("corre"); } }
    else { if (++c.hueco > HUECO_TICKS) c.corre = 0; if (anda && (c.camina += d) >= CAMINA_M) { c.camina = 0; hechas.push("camina"); } }
    for (const a of hechas) visto(e, a);
  };
  return {
    /** Once per tick, after the simulation's step: `quienes` = the people who have a movement step to do now. */
    mirar(quienes: ReadonlySet<number>, t: number): void {
      if (!quienes.size) return;
      const ahora = [...quienes]; // `visto` may change the set
      for (const l of api.lanzamientos()) { const c = cuerpos.get(l.entity); if (c) c.empuje = t + EMPUJE_TICKS; }
      for (const i of api.impulsos()) if (quienes.has(i.entity)) { const c = cuerpos.get(i.entity); if (c) c.empuje = t + EMPUJE_TICKS; visto(i.entity, "impulso"); }
      for (const s of api.trepas()) if (s.que === "corona" && quienes.has(s.entity)) visto(s.entity, "trepa");
      for (const e of ahora) paso(e, t);
    },
    /** Start again: what was walked or jumped for an earlier step is not evidence for the next one. */
    olvidar(e: number): void { cuerpos.delete(e); },
  };
}
