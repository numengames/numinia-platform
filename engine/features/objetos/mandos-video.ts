// Session automation is opt-in. Signals never confer edit rights or credit a manual action.
import type { ServerApi } from "../../packages/feature/src/index.ts";
import { MS_MAX, TICK_HZ } from "../reloj-pista.ts";

export const ARCHIVO = "mandos-video.json";
export const REGLAS_MAX = 64;
export type Regla = { tipo: "cable" | "mision"; evento: string; id: string; accion: "play" | "pausa" | "posicion" | "alternar" | "parar"; ms?: number; espera?: number };
export function leerMandos(valor: unknown, log: (msg: string, path: string) => void): Regla[] {
  if (valor === undefined) return [];
  const error = (path: string) => { log(`${ARCHIVO}${path}: invalid video rule; see docs/extender/mandos-video.md. Disabled.`, path); return []; };
  if (!Array.isArray(valor) || valor.length > REGLAS_MAX) return error("");
  const reglas: Regla[] = [];
  for (const [i, r] of valor.entries()) {
    const row = `[${i}]`;
    if (!r || typeof r !== "object" || Array.isArray(r)) return error(row);
    if (!["cable", "mision"].includes(r.tipo)) return error(`${row}.tipo`);
    if (typeof r.evento !== "string" || !/^[a-zA-Z0-9_-]{1,32}$/.test(r.evento)) return error(`${row}.evento`);
    if (typeof r.id !== "string" || !/^[a-zA-Z0-9_-]{1,16}$/.test(r.id)) return error(`${row}.id`);
    if (!["play", "pausa", "posicion", "alternar", "parar"].includes(r.accion)) return error(`${row}.accion`);
    if (r.accion === "posicion" ? !Number.isInteger(r.ms) || r.ms < 0 || r.ms > MS_MAX : r.ms !== undefined) return error(`${row}.ms`);
    if (r.espera !== undefined && (!Number.isInteger(r.espera) || r.espera < 0 || r.espera > 86400)) return error(`${row}.espera`);
    if (Object.keys(r).some(k => !["tipo", "evento", "id", "accion", "ms", "espera"].includes(k))) return error(row);
    reglas.push(r);
  }
  return reglas;
}

export function conectarMandos(api: ServerApi, reglas: readonly Regla[], mandar: (e: number, r: Regla) => void) {
  if (!reglas.length) return;
  const pendientes = new Map<Regla, { e: number; tick: number; modelo: unknown }>();
  const ultimo = new Map<string, number>();
  function ejecutar(e: number, r: Regla) {
    const t = api.tick();
    if (!api.puede(e, "construir") || t - (ultimo.get(r.id) ?? -Infinity) < TICK_HZ / 4) return;
    ultimo.set(r.id, t);
    mandar(e, r);
  }
  function recibir(tipo: Regla["tipo"], evento: unknown, e: number) {
    if (!api.puede(e, "construir")) return;
    for (const r of reglas) if (r.tipo === tipo && r.evento === evento) {
      if (!r.espera) ejecutar(e, r);
      else if (!pendientes.has(r)) {
        const modelo = api.state.get(r.id)?.modelo;
        if (modelo) pendientes.set(r, { e, tick: api.tick() + r.espera * TICK_HZ, modelo });
      }
    }
  }
  api.listen("disparadores", "senal", m => { if (m.persona === true) recibir("cable", m.disparador, Number(m.quien)); });
  api.listen("misiones", "senal", m => recibir("mision", m.evento, Number(m.quien)));
  if (!reglas.some(r => r.espera)) return;
  api.onLeave(e => { for (const [r, p] of pendientes) if (p.e === e) pendientes.delete(r); });
  api.onTick(t => {
    if (!pendientes.size) return;
    for (const r of reglas) {
      const p = pendientes.get(r);
      if (!p || t < p.tick) continue;
      pendientes.delete(r);
      if (p.modelo === api.state.get(r.id)?.modelo) ejecutar(p.e, r);
    }
  });
  return (id?: string) => { for (const r of reglas) if (!id || r.id === id) pendientes.delete(r); };
}
