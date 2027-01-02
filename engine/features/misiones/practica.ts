// misiones — practising an objective: the server checks you really did it and says so, and nothing else happens. No progress,
// reward, signal, counter or storage: what is practised lives in memory and dies with the connection. Only steps whose doing
// changes nothing (reaching a place, using a thing that has no conversation and is not marked) and that are not the ones to
// do now (those are simply played).
import type { ServerApi } from "../../packages/feature/src/index.ts";
import type { Estado } from "./estado.ts";
import { finBloque } from "./maquina.ts";
import type { Progreso } from "./maquina.ts";

/** `armed`: an arrival only counts after having been outside the place (standing on it when you ask proves nothing). */
export type Practice = { mision: string; paso: number; armed: boolean };

/** null = that step of this player's book may be practised now; else the reason (a key of textos.ts). */
export function practiceRefusal(est: Estado, p: Progreso, mision: string, paso: number): "practica_no" | "practica_toca" | null {
  const m = est.A.misiones.get(mision), s = m?.pasos[paso], act = p.activas[mision];
  if (!m || !s || (!act && !p.hechas.includes(mision))) return "practica_no";
  const cosa = s.tipo === "usa" ? est.A.cosas.get(s.cosa) : undefined;
  if (s.tipo !== "llega_a" && (!cosa || cosa.dialogo || cosa.marcable)) return "practica_no";
  if (!act || paso < act.paso || act.hechos.includes(s.id)) return null;
  if (paso < finBloque(m, act.paso)) return "practica_toca";
  return m.pistas === false ? "practica_no" : null; // ahead: a quest that points at nothing is not probed
}

export function crearPractica(est: Estado, api: ServerApi, prog: (e: number) => Progreso, outside: (e: number, x: Practice) => boolean) {
  const map = est.practicas;
  const say = (e: number, mision: string, paso: number, hecha: boolean) => api.emit("practica", { mision, paso, hecha }, { to: e });
  const stop = (e: number) => { const x = map.get(e); if (x && map.delete(e)) say(e, x.mision, -1, false); };
  const done = (e: number, x: Practice) => { map.delete(e); say(e, x.mision, -1, true); };
  return {
    stop,
    /** paso = -1 only stops. Returns the reason of a no. */
    start(e: number, mision: string, paso: number): "practica_no" | "practica_toca" | null {
      stop(e);
      if (paso < 0) return null;
      const no = practiceRefusal(est, prog(e), mision, paso);
      if (no) return no;
      const x = { mision, paso, armed: false };
      x.armed = outside(e, x);
      map.set(e, x);
      say(e, mision, paso, false);
      return null;
    },
    /** The thing was used and no real step took it: true when it was the one being practised. */
    used(e: number, cosa: string): boolean {
      const x = map.get(e), s = x && est.A.misiones.get(x.mision)?.pasos[x.paso];
      if (!x || s?.tipo !== "usa" || s.cosa !== cosa || practiceRefusal(est, prog(e), x.mision, x.paso)) return false;
      done(e, x);
      return true;
    },
    /** An arrival, looked at every few ticks. */
    walk(e: number): void {
      const x = map.get(e);
      if (!x || est.A.misiones.get(x.mision)?.pasos[x.paso]?.tipo !== "llega_a") return;
      if (practiceRefusal(est, prog(e), x.mision, x.paso)) return stop(e);
      if (outside(e, x)) x.armed = true;
      else if (x.armed) done(e, x);
    },
  };
}
