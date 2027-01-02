// impulso — server part. The simulation does the dash (sim 10: a dash input or the `impulso` order; it sweeps the path, stops before a wall or
// an edge and keeps the 2 s cooldown). This part (1) turns the `impulso` intent into that order for whoever has no input of its own to carry
// it (an agent, another client), refusing with the reason what is plainly impossible now (cooldown, in the air, no direction, reading the
// norms); (2) reads what the simulation did (`api.impulsos()`, after the step) and tells whoever is within 40 m, so the page can draw the trail;
// (3) if an asked dash was not done by the step (no room in front), tells the person.
import { serverPart } from "../../packages/feature/src/index.ts";
import type { ServerApi } from "../../packages/feature/src/index.ts";
import { impulso, ENFRIAMIENTO_S, VER_M } from "./feature.ts";

const TICK_HZ = 20;
export const ENFRIAMIENTO_TICKS = ENFRIAMIENTO_S * TICK_HZ;
export const MOTIVOS = {
  recarga: "Aún no: el impulso se recarga.",
  aire: "Estás en el aire: aterriza para dar el impulso.",
  sin: "Sin dirección no hay impulso: mueve la palanca o una tecla de andar.",
  ahora: "Ahora no puedes dar un impulso.",
  sitio: "No hay sitio delante para el impulso: pared, borde o sin suelo.",
} as const;
/** Ticks the step may take to do an asked dash before the person is told there was no room (the order queue may hold it a tick). */
const ESPERA_TICKS = 2;
const dm = (m: number) => Math.round(m * 10);

export const crearImpulso = () => serverPart(impulso, (api: ServerApi) => {
  const listoEn = new Map<number, number>();   // tick from which the person may dash again (from the dashes the simulation made)
  const pedido = new Map<number, number>();    // asked through the intent at this tick, not yet seen done
  const no = (e: number, motivo: string) => { api.emit("rechazado", { motivo }, { to: e }); };
  api.on("impulso", (e, m) => {
    const dx = Number(m.dx), dz = Number(m.dz);
    if (!(Math.hypot(dx, dz) > 0)) { no(e, MOTIVOS.sin); return; }
    const t = api.tick();
    if (t < (listoEn.get(e) ?? 0)) { no(e, MOTIVOS.recarga); return; }
    if (pedido.has(e)) return; // already asked this very moment
    if (!api.enSuelo(e)) { no(e, MOTIVOS.aire); return; }
    if (!api.ordenar(e, { impulso: { dx, dz } })) { no(e, MOTIVOS.ahora); return; }
    pedido.set(e, t);
  });
  api.onTick((t) => {
    for (const d of api.impulsos()) {
      listoEn.set(d.entity, t + ENFRIAMIENTO_TICKS);
      pedido.delete(d.entity);
      api.emit("impulsa", { quien: d.entity, x0: dm(d.x0), y0: dm(d.y0), z0: dm(d.z0), x1: dm(d.x1), y1: dm(d.y1), z1: dm(d.z1) }, { near: d.entity, radius: VER_M });
    }
    for (const [e, desde] of pedido) if (t >= desde + ESPERA_TICKS) { pedido.delete(e); no(e, MOTIVOS.sitio); }
  });
  api.onLeave((e) => { listoEn.delete(e); pedido.delete(e); });
});

export default crearImpulso();
