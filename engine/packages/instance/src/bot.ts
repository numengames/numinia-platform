// A headless player for tests, benches and the plaza's residents: it only speaks the wire protocol.
import { rngNext, FX_ONE } from "../../core/src/index.ts";
import { TICK_HZ, STICK_MAX, BTN_JUMP, BTN_RUN } from "../../sim/src/index.ts";
import { MSG, decodeWelcome, decodeSnapshot, encodeInput } from "../../net/src/index.ts";
import type { Transport } from "../../net/src/index.ts";

/** MUL1: how far (m) a home bot wanders from its home point: well inside the spacing dispersion.ts keeps between homes. */
export const HOGAR_RADIO_M = 3;
/** A headless bot: speaks the real protocol over any transport, wanders with its own seeded RNG
 * and drifts back towards the centre of the plaza when it strays beyond ~20 m. J2: it runs on some
 * stretches (one in four) and hops now and then (about every 8 s), so the plaza shows both. */
export class Bot {
  readonly t: Transport;
  readonly rng: Uint32Array;
  entity = -1; seq = 0; mx = 0; mz = 0; run = false; seen = 0; lastTick = 0; x = 0; z = 0;
  /** MUL1: where this bot lives, in metres, and how far from it it wanders. Without one it behaves exactly as before
   * (wanders round the centre, ±20 m). With one it walks to its home and wanders round it, so a crowd of bots covers the
   * map instead of bunching round the entry point (places come from dispersion.ts). */
  readonly hogar: { x: number; z: number; radio: number } | null;
  private pasos = 0; private ultX = 0; private ultZ = 0; private atasco = 0;
  constructor(t: Transport, seed: number, hogar: { x: number; z: number; radio?: number } | null = null) {
    this.t = t; this.rng = new Uint32Array([seed >>> 0]);
    this.hogar = hogar ? { x: hogar.x, z: hogar.z, radio: hogar.radio ?? HOGAR_RADIO_M } : null;
    t.onMessage((bytes) => {
      if (bytes[0] === MSG.WELCOME) { const w = decodeWelcome(bytes); this.entity = w.entity; this.x = w.x; this.z = w.z; }
      else if (bytes[0] === MSG.SNAPSHOT) { const s = decodeSnapshot(bytes); if (s) { this.seen = s.others.length; this.lastTick = s.tick; this.x = s.self.x; this.z = s.self.z; } }
    });
  }
  /** Home bot: head for the home point from afar, wander inside its radius once there; a few steps without moving = a wall in the
   * way, so it slides sideways for a moment (alternating sides) instead of pushing against it. Called about once a second. */
  private rumboAHogar(): void {
    const h = this.hogar!, ux = this.x / FX_ONE - h.x, uz = this.z / FX_ONE - h.z, d = Math.hypot(ux, uz);
    const movido = Math.hypot(this.x - this.ultX, this.z - this.ultZ) / FX_ONE; this.ultX = this.x; this.ultZ = this.z;
    if (d > h.radio) {
      const lejos = d > 2 * h.radio;
      this.atasco = lejos && movido < 0.5 ? this.atasco + 1 : 0;
      let dx = -ux / d, dz = -uz / d;
      if (this.atasco >= 2) { const lado = (this.atasco >> 1) % 2 === 0 ? 1 : -1; [dx, dz] = [-dz * lado, dx * lado]; } // slide along the obstacle
      this.mx = Math.round(STICK_MAX * dx) + ((rngNext(this.rng) % 41) - 20);
      this.mz = Math.round(STICK_MAX * dz) + ((rngNext(this.rng) % 41) - 20);
      this.run = d > 12;
    } else {
      this.atasco = 0;
      this.mx = (rngNext(this.rng) % (2 * STICK_MAX + 1)) - STICK_MAX; this.mz = (rngNext(this.rng) % (2 * STICK_MAX + 1)) - STICK_MAX; this.run = false;
      if (d > h.radio * 0.7) { this.mx = ux > 0 ? -Math.abs(this.mx) : Math.abs(this.mx); this.mz = uz > 0 ? -Math.abs(this.mz) : Math.abs(this.mz); }
    }
    this.mx = Math.max(-STICK_MAX, Math.min(STICK_MAX, this.mx)); this.mz = Math.max(-STICK_MAX, Math.min(STICK_MAX, this.mz));
  }
  think(): void {
    this.t.flush?.();
    if (this.hogar) {
      if (this.entity >= 0 && this.pasos++ % TICK_HZ === 0) this.rumboAHogar();
      const hop = rngNext(this.rng) % 160 === 0;
      this.seq = (this.seq + 1) & 0xffff;
      this.t.send(encodeInput(this.seq, this.mx, this.mz, (hop ? BTN_JUMP : 0) | (this.run ? BTN_RUN : 0)), false);
      return;
    }
    if (rngNext(this.rng) % TICK_HZ === 0) { // change direction about once a second
      this.mx = (rngNext(this.rng) % (2 * STICK_MAX + 1)) - STICK_MAX;
      this.mz = (rngNext(this.rng) % (2 * STICK_MAX + 1)) - STICK_MAX;
      this.run = rngNext(this.rng) % 4 === 0;
      const far = 20 * FX_ONE;             // 20 m in Q16.16
      if (this.x > far) this.mx = -Math.abs(this.mx); else if (this.x < -far) this.mx = Math.abs(this.mx);
      if (this.z > far) this.mz = -Math.abs(this.mz); else if (this.z < -far) this.mz = Math.abs(this.mz);
    }
    const hop = rngNext(this.rng) % 160 === 0;
    this.seq = (this.seq + 1) & 0xffff;
    this.t.send(encodeInput(this.seq, this.mx, this.mz, (hop ? BTN_JUMP : 0) | (this.run ? BTN_RUN : 0)), false);
  }
}
