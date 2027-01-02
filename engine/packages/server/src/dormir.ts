// dormir (H2): a world that stays empty goes to sleep — the process leaves cleanly (exit 0) and whoever keeps the door (the
// fleet's gatekeeper, a service manager) wakes it on the next visit. The engine decides; a gatekeeper never closes a world by itself.
//   · MOTOR_VACIO_MIN=<minutes>   leave after this long completely empty, counted from the start or from the last person leaving.
//     Unset, empty or 0 = never (a bare install has no gatekeeper to wake it). Fractions are fine (0.5 = 30 s; tests use them).
//   · IPC, only when the parent started this process with a channel (process.send exists):
//       world → parent  {tipo:"ocupacion", ocupados:n}   once when ready (after listening) and on every change
//       parent → world  {tipo:"dormir"}                  «go to sleep» — obeyed only if the world is still empty
//       world → parent  {tipo:"ocupado", ocupados:n}     the answer when it was not empty (no race with a new arrival)
//   · «occupied» = live visitors (including linked games but not autonomous residents) + 1 while a
//     remote source holds the espejo link. A world with someone or something live on it never sleeps.
// Pure: no sockets, no process. main.ts hands in how to count, how to leave and where to send. Never throws.

/** Longest accepted MOTOR_VACIO_MIN: a week (setTimeout holds ~24 days). */
export const VACIO_MIN_MAX = 7 * 24 * 60;

export type VacioConfig = { ok: true; minutos: number } | { ok: false; error: string };

/** Read MOTOR_VACIO_MIN: unset/empty/0 = off (0); a number of minutes up to a week (fractions allowed). Anything else is refused with what to write. */
export function leerVacioMin(v: string | undefined): VacioConfig {
  if (v === undefined || v.trim() === "") return { ok: true, minutos: 0 };
  const t = v.trim();
  const n = /^\d+(\.\d+)?$/.test(t) ? Number(t) : NaN;
  if (!Number.isFinite(n) || n > VACIO_MIN_MAX) {
    return { ok: false, error: `MOTOR_VACIO_MIN=${t.slice(0, 20)} is not a number of minutes from 0 to ${VACIO_MIN_MAX}: write how long the world may stay empty before it sleeps (0 or unset = never; fractions allowed) / no es un número de minutos` };
  }
  return { ok: true, minutos: n };
}

export type MensajeDormir = { tipo: "ocupacion"; ocupados: number } | { tipo: "ocupado"; ocupados: number };

export type OpcionesDormir = {
  /** minutes empty before leaving; 0 = no timer (the IPC `dormir` order still works) */
  minutos: number;
  /** how many are in right now (people + a live remote link), read fresh every time: never a cached number */
  ocupados: () => number;
  /** leave cleanly. Called in the same tick that the world was seen empty, so nobody can slip in between the check and the close. */
  salir: (motivo: "vacio" | "dormir") => void;
  /** tell the parent (only when there is a channel) */
  enviar?: (m: MensajeDormir) => void;
  log?: (l: string) => void;
  /** safety net: re-read the count this often, in case a change was not announced through `cambio` (default 1000 ms; 0 = off) */
  sondeoMs?: number;
};

export type Dormir = {
  /** the world is listening: tell the parent the count and start counting the empty time */
  iniciar(): void;
  /** someone connected or left (the server's `cambioOcupacion`); the argument is ignored, the count is re-read */
  cambio(_n?: number): void;
  /** a message from the parent; anything that is not a known order is ignored */
  mensaje(m: unknown): void;
  /** stop timers (when leaving) */
  parar(): void;
};

export function crearDormir(o: OpcionesDormir): Dormir {
  const log = o.log ?? (() => {});
  let ultimo = -1, plazo: ReturnType<typeof setTimeout> | null = null, sondeo: ReturnType<typeof setInterval> | null = null, saliendo = false;
  const ms = Math.max(0, Math.round(o.minutos * 60_000));
  const cuenta = (): number => { try { const n = o.ocupados(); return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0; } catch { return 1; } }; // a count that fails counts as occupied: never sleep on a doubt
  const enviar = (m: MensajeDormir) => { try { o.enviar?.(m); } catch { /* the parent is gone: its disconnect leaves us */ } };
  const quitarPlazo = () => { if (plazo) { clearTimeout(plazo); plazo = null; } };
  const irse = (motivo: "vacio" | "dormir") => {
    if (saliendo) return;
    saliendo = true; quitarPlazo(); if (sondeo) { clearInterval(sondeo); sondeo = null; }
    log(motivo === "vacio" ? `[dormir] vacío ${o.minutos} min: me duermo (salgo con 0) / empty for ${o.minutos} min: going to sleep` : "[dormir] el portero pide dormir y sigo vacío: salgo / asked to sleep and still empty: leaving");
    o.salir(motivo);
  };
  const armar = () => {
    quitarPlazo();
    if (ms <= 0 || saliendo) return;
    plazo = setTimeout(() => {
      plazo = null;
      const n = cuenta(); // revalidate: a visit may have come and the count not been announced
      if (n > 0) { ultimo = -1; revisar(); return; }
      irse("vacio");
    }, ms);
    plazo.unref?.(); // the server keeps the process alive, never this timer
  };
  const revisar = () => {
    if (saliendo) return;
    const n = cuenta();
    if (n === ultimo) return;
    ultimo = n;
    enviar({ tipo: "ocupacion", ocupados: n });
    if (n > 0) quitarPlazo(); else armar(); // empty again: the clock restarts from this last departure
  };
  return {
    iniciar() {
      revisar();
      const cada = o.sondeoMs ?? 1000;
      if (cada > 0 && !sondeo && (ms > 0 || o.enviar)) { sondeo = setInterval(revisar, cada); sondeo.unref?.(); }
    },
    cambio() { revisar(); },
    mensaje(m) {
      if (typeof m !== "object" || m === null || (m as { tipo?: unknown }).tipo !== "dormir") return;
      const n = cuenta();
      if (n > 0) { enviar({ tipo: "ocupado", ocupados: n }); revisar(); return; }
      irse("dormir");
    },
    parar() { quitarPlazo(); if (sondeo) { clearInterval(sondeo); sondeo = null; } },
  };
}
