// bots-mezcla (A03-M4): what turns walking bots into people: who talks, writes and uses things, and a bad connection made
// INSIDE the bot process (the system's network is never touched). Pure except for the clock the caller passes.

/** Exactly `parte` (0..1) of the bots take a role, spread evenly by global index; `desfase` keeps two roles off the same bots. */
export const tocaPapel = (indice: number, parte: number, desfase = 0): boolean =>
  Math.floor((indice + desfase + 1) * parte + 1e-9) > Math.floor((indice + desfase) * parte + 1e-9);

/** One direction of one connection: every message waits `base ± variacion` ms and never overtakes the one before it
 * (a WebSocket is TCP: late, never out of order). `soltar(now)` delivers what is due. */
export class Enlace {
  private cola: { a: number; fn: () => void }[] = [];
  private ultima = 0;
  private readonly base: number;
  private readonly variacion: number;
  private readonly azar: () => number;
  constructor(base: number, variacion: number, azar: () => number = Math.random) { this.base = base; this.variacion = variacion; this.azar = azar; }
  meter(ahora: number, fn: () => void): void {
    const espera = Math.max(0, this.base + (this.azar() * 2 - 1) * this.variacion);
    this.ultima = Math.max(this.ultima, ahora + espera);
    this.cola.push({ a: this.ultima, fn });
  }
  soltar(ahora: number): void {
    let i = 0;
    while (i < this.cola.length && this.cola[i]!.a <= ahora) this.cola[i++]!.fn();
    if (i) this.cola.splice(0, i);
  }
  get pendientes(): number { return this.cola.length; }
}
