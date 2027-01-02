// misiones — whose progress: the key it is kept under, saving it, the checks it arms and what a player is told when it is too early.
import { corta } from "./formato.ts";
import { esperaLlegada, esperaMovimiento, leerProgreso, nuevoProgreso, proximaEspera } from "./maquina.ts";
import type { Progreso } from "./maquina.ts";
import type { Estado } from "./estado.ts";

/** P3: the same notice of a step's `antes` is sent to a player at most once in this many ms. */
export const ANTES_CADA_MS = 5000;

export function progresoDe(est: Estado) {
  const { tx, ahora, progresos, claveDe, llegadas, esperas, avisosAntes } = est;
  // ---- whose progress: per guest (saved), or per connection for bots and agents without identity ----
  const clave = (e: number) => { const w = est.M?.who(e); const k = w ? `g:${w.id}` : `e${e}`; claveDe.set(e, k); return k; };
  const prog = (e: number): Progreso => {
    const k = clave(e);
    let p = progresos.get(k);
    if (!p) { p = k.startsWith("g:") ? leerProgreso(est.M?.store.get(`p:${k.slice(2)}`)) : nuevoProgreso(); progresos.set(k, p); }
    return p;
  };
  const guardar = (e: number, p: Progreso) => { const w = est.M?.who(e); if (w && est.M && !est.M.store.set(`p:${w.id}`, p)) est.M.log(`no pude guardar el progreso de ${w.id}`); };
  /** Every connection of the same guest (two tabs of one browser share the book); just this one without identity. */
  const suyos = (e: number): number[] => { const k = claveDe.get(e) ?? clave(e); return k.startsWith("g:") ? (est.M?.players() ?? []).filter((x) => claveDe.get(x) === k) : [e]; };
  /** P16: the key under which a connection's progress (and so its rounds) is kept. */
  const kx = (e: number) => claveDe.get(e) ?? clave(e);
  const revisarLlegadas = (e: number) => { const p = prog(e), espera = esperaLlegada(p, est.A), mueve = esperaMovimiento(p, est.A); for (const x of suyos(e)) { if (espera) llegadas.add(x); else llegadas.delete(x); if (mueve) est.moviles.add(x); else est.moviles.delete(x); est.olvidarMovimiento(x); } };
  /** U14 (5): when this player's next wait ends, for each of its connections (the tick sends them the book then). */
  const revisarEsperas = (e: number) => { const vence = proximaEspera(prog(e), est.A, ahora()); for (const x of suyos(e)) { if (vence === null) esperas.delete(x); else esperas.set(x, vence); } };
  /** U14 (5): «Todavía no: faltan 7 s para «Abre el cofre…».» — when someone tries a step that still waits. */
  const todaviaNo = (e: number, w: { mision: string; paso: number; faltaMs: number }) => {
    const s = Math.max(1, Math.ceil(w.faltaMs / 1000)), texto = est.para(e).misiones.get(w.mision)?.pasos[w.paso]?.texto ?? "";
    return corta(s === 1 ? tx(e, "espera_1", { texto }) : tx(e, "espera_n", { s, texto }), 160);
  };
  /** P3: «Recoja antes el cuaderno…» — tried a step that is still locked behind an earlier one and that has an `antes`: tell
   * this connection (the aviso event), at most once every ANTES_CADA_MS per step. True when it was sent now. */
  const avisarAntes = (e: number, ws: { mision: string; paso: number; antes: string }[]): boolean => {
    const t = ahora();
    let por = avisosAntes.get(e);
    for (const w of ws) {
      const k = `${w.mision}:${w.paso}`, ultimo = por?.get(k);
      if (ultimo !== undefined && t - ultimo < ANTES_CADA_MS) continue;
      if (!por) avisosAntes.set(e, (por = new Map()));
      por.set(k, t);
      est.M?.emit("aviso", { texto: corta(w.antes, 160) }, { to: e });
      return true;
    }
    return false;
  };
  const rechazarP = (e: number, motivo: string) => { est.P?.emit("rechazado", { motivo: corta(motivo, 160) }, { to: e }); };
  const rechazarM = (e: number, motivo: string) => { est.M?.emit("rechazado", { motivo: corta(motivo, 160) }, { to: e }); };
  return { clave, prog, guardar, suyos, kx, revisarLlegadas, revisarEsperas, todaviaNo, avisarAntes, rechazarP, rechazarM };
}
export type Progresos = ReturnType<typeof progresoDe>;
