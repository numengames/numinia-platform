// espera (A06-M3): the tool `esperar` — «tell me when it happens» instead of looking again and again. It watches the body tick by tick
// (the body's own 20 Hz clock, so a stepped world gives repeatable runs) until a walk ends, the world says something or a call comes.
// «llegada» is only ever answered when the body IS at its point: a walk that stopped or got stuck says why, never «you are there».
import { LLEGADO_M } from "./index.ts";
import type { Cuerpo, Meta } from "./index.ts";

export const ESPERAS = ["llegada", "mundo", "llamada"] as const;
export type Hasta = (typeof ESPERAS)[number];
const BLOQUEO_TICKS = 40;   // 2 s without getting closer = the way is blocked (walking covers 4 m in that time)
const AVANCE_M = 0.25;      // …«closer» (or «moved», when following somebody) means at least this much
const SALTO_M = 0.6;        // more than this in one tick is not walking (a run does not reach it): somebody moved the body
const HOLGURA_M = 0.15;            // the server may nudge the body a little after the last step

export type Motivo = "llegada" | "bloqueada" | "parada" | "cambiada" | "sin_destino" | "perdida" | "movido" | "mundo" | "llamada" | "tiempo" | "desconectada";
/** How a wait ended; `faltan` = metres still to walk to the point (only for a walk that has a point or a person). */
export type FinDeEspera = { motivo: Motivo; faltan?: number; meta?: Exclude<Meta, null> } | null; // null = cancelled

type Mira = () => FinDeEspera;

/** Watch a walk: the returned check is called once now and then after every body tick. */
export function miraLlegada(c: Cuerpo): Mira {
  const alEmpezar = c.meta, meta = alEmpezar ?? c.destino;
  let mejor = Infinity, desde = c.tick, ultimo = c.posicion(), antes = ultimo;
  return () => {
    if (!meta) return { motivo: "sin_destino" };
    const me = c.posicion(), salto = Math.hypot(me.x - antes.x, me.z - antes.z) > SALTO_M;
    antes = me;
    if (salto) { mejor = Infinity; desde = c.tick; ultimo = me; } // pushed or teleported: measure again from here
    if (c.meta && c.meta !== meta) return { motivo: "cambiada" };
    let punto: { x: number; z: number }, cerca: number;
    if (meta.tipo === "ir") { punto = meta; cerca = LLEGADO_M + HOLGURA_M; }
    else {
      const o = c.s.remotePositions().find((r) => r.id === meta.entidad);
      if (!o) return { motivo: "perdida", meta };
      punto = o; cerca = meta.distancia + HOLGURA_M;
    }
    const faltan = Math.hypot(punto.x - me.x, punto.z - me.z);
    if (faltan <= cerca) return { motivo: "llegada", faltan, meta };
    if (!c.meta) return { motivo: c.cumplido === meta ? "movido" : "parada", faltan, meta };
    // a walk to a point must get closer; after a person (who also moves) it is enough that the body moves
    const avanza = meta.tipo === "ir" ? faltan < mejor - AVANCE_M : Math.hypot(me.x - ultimo.x, me.z - ultimo.z) >= AVANCE_M;
    if (avanza) { mejor = faltan; ultimo = me; desde = c.tick; }
    else if (c.tick - desde >= BLOQUEO_TICKS) return { motivo: "bloqueada", faltan, meta }; // stuck now is stuck, however the body got here
    return null;
  };
}

/** Run `mira` now and after every body tick until it answers, `segundos` of body time pass, the body is gone, or `senal` aborts (→ null).
 * The real-time guard only matters when the ticks stop coming (the connection dropped, or the bridge is closing). */
export function esperarEnElCuerpo(o: { cuerpo: Cuerpo; ticks: number; mira: Mira; sigue: () => boolean; senal?: AbortSignal }): Promise<FinDeEspera> {
  const { cuerpo: c, mira, senal } = o;
  if (senal?.aborted) return Promise.resolve(null);
  return new Promise((ok) => {
    const t0 = c.tick, limiteReal = Date.now() + (o.ticks * 50) + 5000;
    let soltar = () => {}, guarda: ReturnType<typeof setInterval> | null = null;
    const fin = (r: FinDeEspera) => { soltar(); if (guarda) clearInterval(guarda); senal?.removeEventListener("abort", cortar); ok(r); };
    const cortar = () => fin(null);
    const comprobar = () => {
      if (!o.sigue()) return fin({ motivo: "desconectada" });
      const r = mira();
      if (r) fin(r); else if (c.tick - t0 >= o.ticks) fin({ motivo: "tiempo" });
    };
    senal?.addEventListener("abort", cortar);
    soltar = c.alPaso(comprobar);
    guarda = setInterval(() => { if (!o.sigue()) fin({ motivo: "desconectada" }); else if (Date.now() > limiteReal) fin({ motivo: "tiempo" }); }, 250);
    comprobar();
  });
}
