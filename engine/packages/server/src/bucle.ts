// bucle: when the next tick of the fixed-rate loop runs. Pure: the caller gives the clock, so it is tested with a fake one.
// Ticks are scheduled against an anchor, so timer drift never accumulates. A loop that falls behind catches up by running
// ticks back to back, but never more than TICKS_SEGUIDOS_MAX in a row: then what is still owed is dropped and counted, the
// schedule is anchored again and the loop pauses one whole tick. Tick numbers stay contiguous: the world runs slower, it
// never skips. Only WHEN a tick runs changes, never what it does.

/** Most ticks run in a row without a pause (limits.json ticks_in_a_row_max). */
export const TICKS_SEGUIDOS_MAX = 5;

export class Ritmo {
  /** Ticks dropped since start. */
  descartados = 0;
  private debido: number;          // when the next tick is due
  private seguidos = 0;            // ticks run in a row without a pause
  private readonly tickMs: number;
  private readonly fila: Uint32Array; // ticks dropped after each of the last `ventana` ticks
  private corridos = 0;
  private perdidosVentana = 0;

  constructor(tickMs: number, ahora: number, ventana = 200) {
    this.tickMs = tickMs; this.debido = ahora; this.fila = new Uint32Array(ventana);
  }

  /** How late a tick starting at `ahora` is (ms; negative = early). */
  retraso(ahora: number): number { return ahora - this.debido; }

  /** Call when a tick has ended. Returns how long to wait before the next one (ms). */
  despues(ahora: number): number {
    this.seguidos++;
    this.debido += this.tickMs;
    let espera = this.debido - ahora, perdidos = 0;
    if (espera > 0) this.seguidos = 0;
    else if (this.seguidos < TICKS_SEGUIDOS_MAX) espera = 0;
    else {
      perdidos = Math.floor(-espera / this.tickMs) + 1;
      this.debido = ahora + this.tickMs; espera = this.tickMs; this.seguidos = 0;
    }
    const i = this.corridos++ % this.fila.length;
    this.perdidosVentana += perdidos - this.fila[i]; this.fila[i] = perdidos;
    this.descartados += perdidos;
    return espera;
  }

  /** Simulated time against real time over the last `ventana` ticks: 1 = nothing dropped, 0.5 = the world runs at half speed. */
  factor(): number {
    const n = Math.min(this.corridos, this.fila.length);
    return n === 0 ? 1 : n / (n + this.perdidosVentana);
  }
}
