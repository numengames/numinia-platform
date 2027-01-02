// Light, solar clock and ground texture scale by zone: what ONE person sees where they stand. The server decides and tells
// only that person, and only when it changes. The shared environment, the saved state and the simulation are never touched,
// so leaving a zone or switching it off needs no undo: the person is back on whatever the world has now.
import { fx } from "../../packages/core/src/index.ts";
import { decodeLawZones, lawOffset } from "../../packages/core/src/law-zones.ts";
import type { ServerApi } from "../../packages/feature/src/index.ts";
import { solDeHora } from "./esquema.ts";
import { CAMPO } from "./leyes.ts";
import type { Profile } from "./leyes.ts";

const TICK_HZ = 20;
const LEYES_VISUALES = Object.values(CAMPO);
/** Each visual law's bit in an anomaly notice (anomalies.ts): light, solar clock, ground scale. */
const MARCA: Record<number, number> = { [CAMPO.exposicion]: 4, [CAMPO.ambiente]: 4, [CAMPO.reloj]: 8, [CAMPO.sueloEscala]: 16 };

/** `activa(i)`: is zone i of the file on now? `global`: is the world's profile on? `horaMundo`: the shared clock. `cadaTicks`: how often a clock moves. */
export function visualZones(api: ServerApi, leyes: Profile, o: { activa(i: number): boolean; global(): boolean; horaMundo(): number; cadaTicks: number }) {
  // The same decoder and edges as gravity and pace: a border is in the same place for every law.
  const zonas = leyes.zonas.map((z, i) => ({ i, z, tabla: decodeLawZones(`0,0,0,0,2000,100;${z.fila}`)! })).filter(({ z }) => z.campos);
  const ganadora = (campo: number, x: number, z: number) =>
    zonas.find((q) => (q.z.campos & campo) && o.activa(q.i) && lawOffset(q.tabla, x, z, 0) > 0);

  if (zonas.length) {
    // One clock per zone, the same for everyone in it. It starts when the zone is switched on and is dropped when it is switched off.
    const relojes = new Map<number, { desde: number; inicio: number; hora: number }>();
    const previas = new Map<number, string>();
    api.onLeave((e) => { previas.delete(e); });
    api.onTick((t) => {
      for (const { i, z } of zonas) {
        if (!(z.campos & CAMPO.reloj)) continue;
        if (!o.activa(i)) { relojes.delete(i); continue; }
        let r = relojes.get(i);
        if (!r) { const inicio = (z.ajustes.hora ?? o.horaMundo()) % 24; relojes.set(i, r = { desde: t, inicio, hora: inicio }); }
        // From the start tick, not by adding steps: no drift.
        const ciclo = z.ajustes.ciclo ?? 0;
        if (ciclo > 0 && t % o.cadaTicks === 0) r.hora = Math.round((r.inicio + (24 * (t - r.desde)) / (TICK_HZ * 60 * ciclo)) * 20) / 20 % 24;
      }
      for (const e of api.players()) {
        const p = api.position(e);
        if (!p) continue;
        const x = fx(p.x), z = fx(p.z), m: Record<string, number> = { campos: 0 };
        for (const campo of LEYES_VISUALES) {
          const q = ganadora(campo, x, z);
          if (!q) continue;
          m.campos |= campo;
          if (campo === CAMPO.exposicion) m.exposicion = q.z.ajustes.exposicion;
          else if (campo === CAMPO.ambiente) m.ambiente = q.z.ajustes.ambiente;
          else if (campo === CAMPO.sueloEscala) m.sueloEscala = q.z.ajustes.sueloEscala;
          else { const hora = relojes.get(q.i)!.hora, sol = solDeHora(hora); m.hora = hora; m.solAltura = sol.altura; m.solRumbo = sol.rumbo; }
        }
        const clave = m.campos ? JSON.stringify(m) : "";
        if (clave === (previas.get(e) ?? "")) continue;
        if (clave) previas.set(e, clave); else previas.delete(e);
        api.emit("visual", m, { to: e });
      }
    });
  }

  return {
    /** Does any visual law carry an anomaly mark? Without one the notices need not look. */
    marcada: (leyes.marker & ~3) !== 0 || zonas.some(({ z }) => z.anomaly),
    /** The marks of the visual laws that rule here, law by law: a zone's own mark, or the world's where no zone speaks. */
    marcas(x: number, z: number): number {
      let out = 0;
      for (const campo of LEYES_VISUALES) {
        const q = ganadora(campo, x, z);
        if (q ? q.z.anomaly : o.global() && leyes.marker !== 0 && (leyes.campos & campo) !== 0) out |= MARCA[campo];
      }
      return out;
    },
  };
}
