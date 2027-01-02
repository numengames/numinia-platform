// freno (A05-M9): the brake on wrong administration codes, counted per ORIGIN address so a stranger's guesses never lock
// the administrator out. Pure (no clock, no sockets); memory only: an address is never written to disk or to the log.
//   · The key is tope-ip's `ipDeConexion`: IPv4 whole, IPv6 by its /64 (one home or server holds a whole one). A local
//     socket with no forwarded address shares the key «local»; so does everyone behind one undeclared proxy (they share its address).
//   · No world-wide second barrier: any such cap could be filled by a stranger with many addresses, which is the very lockout
//     this removes. Guessing stays hopeless without it (the code has 12 characters or more).
//   · At most FRENO_CUPO addresses. A new one evicts the oldest that is NOT braked; a braked one is never forgotten before
//     its window ends. With every slot braked a new address is not counted (and not refused).

export const FRENO_CUPO = 4096;
/** The administration code has ONE brake for its three doors (/mundo, /apps, /dueño): server.ts makes it and hands it to
 *  all three, so a wrong code at one door counts at the others. The number is that of the strictest door there was. */
export const FRENO_ADMIN_MAX = 3;
export const FRENO_ADMIN_VENTANA_MS = 10 * 60_000;
export const crearFrenoAdmin = (): Freno => crearFreno(FRENO_ADMIN_MAX, FRENO_ADMIN_VENTANA_MS);

export type Freno = {
  /** Milliseconds this origin still has to wait; 0 = it may try. */
  espera: (origen: string | null, ahora: number) => number;
  /** A wrong code from this origin. */
  fallo: (origen: string | null, ahora: number) => void;
  /** How many origins are remembered. */
  direcciones: () => number;
};

/** Braked = `max` wrong codes within `ventanaMs`; it ends when the oldest of them leaves the window. */
export function crearFreno(max: number, ventanaMs: number, cupo = FRENO_CUPO): Freno {
  const fallos = new Map<string, number[]>(); // origin -> times of its last wrong codes (at most `max`), least recently failed first
  const vivos = (k: string, ahora: number): number[] => (fallos.get(k) ?? []).filter((t) => ahora - t < ventanaMs);
  const hacerSitio = (ahora: number): boolean => {
    for (const k of fallos.keys()) if (vivos(k, ahora).length < max) return fallos.delete(k);
    return false;
  };
  return {
    espera: (origen, ahora) => {
      const t = vivos(origen ?? "local", ahora);
      return t.length < max ? 0 : t[0]! + ventanaMs - ahora;
    },
    fallo: (origen, ahora) => {
      const k = origen ?? "local", t = [...vivos(k, ahora), ahora].slice(-max);
      if (!fallos.delete(k) && fallos.size >= cupo && !hacerSitio(ahora)) return;
      fallos.set(k, t);
    },
    direcciones: () => fallos.size,
  };
}
