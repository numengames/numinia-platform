// Voice of one instance: who hears each frame (U10, M17), the clips for an AI and its lines (consola-ia), and who reads captions.
// Relay only: nothing is stored or decoded. It asks the instance about the world through `VozContexto`.
import { rollWindow, fxToFloat, FX_ONE } from "../../core/src/index.ts";
import { TICK_HZ } from "../../sim/src/index.ts";
import type { SimState } from "../../sim/src/index.ts";
import {
  leerVozSubida, codificarVozBajada, elegirVoces, VOZ_RADIO_M, VOZ_TRAMAS_S, VOZ_TOPE, VOZ_LECTORES_TICKS,
  leerVozIA, leerCortarIA, codificarCortarIA, codificarVozIAPieza, codificarVozIALinea, VOZIA_INICIO, VOZIA_FIN, VOZIA_CLIP_MAX, VOZIA_CODIGO_MUNDO, VOZIA_FUERA, VOZIA_LARGO, VOZIA_ORDEN, VOZIA_FALLO, VOZIA_SIN_VOZ,
} from "../../net/src/index.ts";
import type { VozBurbujas } from "../../feature/src/index.ts";
import type { Conn } from "./conexion.ts";
import { SNAPSHOT_BUFFER_MAX } from "./opciones.ts";
import type { InstanceOptions } from "./opciones.ts";

/** What voice needs from its instance. The arrays are the instance's own, read live. */
export type VozContexto = {
  readonly sim: SimState;
  readonly opts: InstanceOptions;
  readonly conns: readonly Conn[];                    // in join order
  readonly byEntity: readonly (Conn | undefined)[];
  llena(c: Conn): boolean;                            // BP1: is this connection's send buffer over the cap?
};

export class Voz {
  private readonly ctx: VozContexto;
  constructor(ctx: VozContexto) { this.ctx = ctx; }
  readonly vozStats = { recibidas: 0, enviadas: 0, descartadas: 0, omitidas: 0, burbuja: 0, escenario: 0 };
  /** burbujas: which bubble each person is in, kept up to date by the feature once per tick (none = the world has no bubbles). */
  burbujas: VozBurbujas | null = null;
  /** consola-ia: who stands inside which AI's bubble, kept by the feature `burbuja` (none = clips for an AI are refused). */
  dentroDeIA: ((ia: number, quien: number) => boolean) | null = null;
  /** consola-ia story 3: counters only (nothing of a clip is ever kept). */
  readonly vozIAStats = { clips: 0, bytes: 0, rechazados: 0, lineas: 0, cortes: 0 };
  private lineaVozIA(a: Conn, ia: number, codigo: number, texto = ""): void {
    const b = codificarVozIALinea(codigo, ia, texto);
    if (b && !this.ctx.llena(a)) a.transport.send(b, true);
  }
  /** consola-ia story 3: a clip for an AI goes from a person to THAT AI's connection alone (never to anyone else, never kept), and the AI's
   * line goes back to the person alone. The relay decides everything: the page's word counts for nothing but which AI it wants. */
  vozIA(from: Conn, bytes: Uint8Array): void {
    const m = leerVozIA(bytes);
    if (!m) { from.bad++; return; }
    if (m.tipo === "linea") { // the AI's answer: to the person it came from, if they are still inside its bubble
      if (!from.who?.ia || m.codigo >= VOZIA_CODIGO_MUNDO) { from.bad++; return; }
      const a = this.ctx.byEntity[m.entidad];
      if (!a || a.enlace || a.who?.ia || !this.dentroDeIA?.(from.entity, m.entidad)) return;
      const out = codificarVozIALinea(m.codigo, from.entity, m.texto);
      if (!out) return;
      if (this.ctx.llena(a)) { this.vozStats.omitidas++; return; } // BP1: the same cap as voice
      a.transport.send(out, true); this.vozIAStats.lineas++;
      return;
    }
    if (from.who?.ia) { from.bad++; return; } // an AI sends no clips: people do
    const sinVoz = typeof this.ctx.opts.sinVoz === "function" ? this.ctx.opts.sinVoz() : this.ctx.opts.sinVoz;
    let c = from.vozIA;
    if (m.inicio) {
      c = from.vozIA = { ia: m.entidad, n: 0, mal: false };
      const dest = this.ctx.byEntity[m.entidad];
      const motivo = sinVoz ? VOZIA_SIN_VOZ : !dest || dest.enlace || !dest.who?.ia || !this.dentroDeIA?.(m.entidad, from.entity) ? VOZIA_FUERA : 0;
      if (motivo) { c.mal = true; this.vozIAStats.rechazados++; this.lineaVozIA(from, m.entidad, motivo); }
      else this.vozIAStats.clips++;
    } else if (!c || c.ia !== m.entidad) { from.bad++; this.vozIAStats.rechazados++; this.lineaVozIA(from, m.entidad, VOZIA_ORDEN); from.vozIA = { ia: m.entidad, n: 0, mal: true }; return; }
    if (c.mal) { if (m.fin) from.vozIA = undefined; return; }
    const dest = this.ctx.byEntity[c.ia];
    if (!dest || dest.enlace || !this.dentroDeIA?.(c.ia, from.entity)) { c.mal = true; this.vozIAStats.rechazados++; this.lineaVozIA(from, c.ia, VOZIA_FUERA); return; } // it walked out of the bubble in the middle
    // BP1: no clip starts into a socket over the cap; once started it may queue one whole clip more (the page sends all its pieces at once).
    if ((dest.transport.buffered?.() ?? 0) > (this.ctx.opts.bufferMax ?? SNAPSHOT_BUFFER_MAX) + (m.inicio ? 0 : VOZIA_CLIP_MAX)) { c.mal = true; this.vozStats.omitidas++; this.lineaVozIA(from, c.ia, VOZIA_FALLO); if (m.fin) from.vozIA = undefined; return; }
    c.n += m.datos.length;
    if (c.n > VOZIA_CLIP_MAX) { c.mal = true; this.vozIAStats.rechazados++; this.lineaVozIA(from, c.ia, VOZIA_LARGO); return; }
    const out = codificarVozIAPieza((m.inicio ? VOZIA_INICIO : 0) | (m.fin ? VOZIA_FIN : 0), from.entity, m.datos);
    if (out) { dest.transport.send(out, true); this.vozIAStats.bytes += m.datos.length; }
    if (m.fin) from.vozIA = undefined;
  }
  /** consola-ia story 5: «cut» goes from a person to THE AI whose bubble holds them, and to nobody else; nothing is kept. Not inside its bubble, not an AI, an AI sending it: dropped. */
  cortarIA(from: Conn, bytes: Uint8Array): void {
    const m = leerCortarIA(bytes);
    if (!m) { from.bad++; return; }
    if (from.who?.ia) { from.bad++; return; } // an AI cuts nobody: people do
    const dest = this.ctx.byEntity[m.entidad];
    if (!dest || dest.enlace || !dest.who?.ia || !this.dentroDeIA?.(m.entidad, from.entity)) { this.vozIAStats.rechazados++; return; }
    const out = codificarCortarIA(from.entity);
    if (out) { dest.transport.send(out, true); this.vozIAStats.cortes++; }
  }
  /** U10: who hears a voice frame — players that have the speaker in their area of interest and within VOZ_RADIO_M.
   * Never everyone, never stored, never decoded. Over VOZ_TRAMAS_S frames a second the rest are dropped.
   * M17 trozo 1: a listener hears at most VOZ_TOPE voices at once — the nearest speakers that spoke in the last second
   * (`elegirVoces`, pure, in net/voz.ts). The chosen set is cached per listener and recomputed when a speaker it has not
   * considered starts, or every 10 ticks (half a second): cost O(listeners × speakers), small, never per frame.
   * Stage (`escenario`): the DOCUMENTED EXCEPTION to AGENTS rule 4 («never broadcast to everyone»). A speaker whom
   * moderation put on stage (/escenario, roles-mundo.ts) is heard by every connected page, whatever its area of interest
   * or distance, with the VOZ_ESCENARIO flag so the page plays it unpanned: one or two voices for all — the same fan-out
   * as the zone chat, only for whoever moderation chose, never for the crowd. Stage voices do not count against the cap. */
  relayVoice(from: Conn, bytes: Uint8Array): void {
    const v = leerVozSubida(bytes);
    if (!v) { from.bad++; return; }
    const now = this.ctx.sim.tick, w = rollWindow((from.voz ??= { desde: now, n: 0 }), now);
    if (++w.n > VOZ_TRAMAS_S) { this.vozStats.descartadas++; return; }
    this.vozStats.recibidas++;
    from.vozUltima = now;
    const e = from.entity;
    if (this.ctx.opts.escenario?.(e)) { // stage: everyone connected, unpanned (see above)
      const out = codificarVozBajada(bytes, e, true);
      for (const c of this.ctx.conns) {
        if (c === from || c.enlace) continue;
        if (this.ctx.llena(c)) { this.vozStats.omitidas++; continue; } // BP1: stale voice is worth nothing queued
        c.transport.send(out, false); this.vozStats.enviadas++;
        if (c.leeSub) (from.vozLeen ??= new Map()).set(c.entity, now);
      }
      this.vozStats.escenario++;
      return;
    }
    const X = this.ctx.sim.tf.cols.x, Z = this.ctx.sim.tf.cols.z, r2 = (VOZ_RADIO_M * FX_ONE) ** 2;
    const B = this.burbujas, bh = B ? B.de(e) : -1; // the speaker's bubble, once per frame; the listener's is one lookup each (the table is worked out per tick)
    let out: Uint8Array | null = null;
    for (const c of this.ctx.conns) {
      if (c === from || c.enlace) continue;
      let cerca = false; // inside the SAME bubble: heard whatever the distance or the area of interest (the bubble is the room)
      if (B) {
        const bo = B.de(c.entity);
        if (bh >= 0 && bh === bo) cerca = true;
        else if ((bh >= 0 || bo >= 0) && ((bh >= 0 && !B.abierta(bh)) || (bo >= 0 && !B.abierta(bo)))) { this.vozStats.burbuja++; continue; } // private: the game does not leave the bubble and the square does not enter it
      }
      if (!cerca) {
        if (!c.visible?.includes(e)) continue;
        const dx = X[c.entity] - X[e], dz = Z[c.entity] - Z[e];
        if (dx * dx + dz * dz > r2) continue;
      }
      if (this.ctx.opts.oye && !this.ctx.opts.oye(e, c.entity)) continue; // F1: silenced by the world's roles, or blocked by this listener
      if (!this.elegida(c, e, now)) continue;
      if (this.ctx.llena(c)) { this.vozStats.omitidas++; continue; } // BP1: stale voice is worth nothing queued
      out ??= codificarVozBajada(bytes, e);
      c.transport.send(out, false); this.vozStats.enviadas++;
      if (c.leeSub) (from.vozLeen ??= new Map()).set(c.entity, now); // subtitulos: one flag test per delivered frame
    }
  }
  /** subtitulos: how many people who read captions were sent this speaker's voice in the last VOZ_LECTORES_TICKS ticks. Forgets the stale ones. */
  vozLectores(entity: number): number {
    const m = this.ctx.byEntity[entity]?.vozLeen;
    if (!m || !m.size) return 0;
    const now = this.ctx.sim.tick;
    let n = 0;
    for (const [e, t] of m) { if (now - t < VOZ_LECTORES_TICKS && this.ctx.byEntity[e]?.leeSub) n++; else m.delete(e); }
    return n;
  }
  /** M17: does listener `c` hear speaker `e` now? Among the VOZ_TOPE nearest of those speaking in the last second. */
  private elegida(c: Conn, e: number, now: number): boolean {
    let o = c.vozOidas;
    if (!o || now - o.tick >= 10 || !o.considerados.has(e)) {
      const X = this.ctx.sim.tf.cols.x, Z = this.ctx.sim.tf.cols.z, visible = c.visible ?? [];
      const hablantes: { id: number; x: number; z: number; escenario: boolean; visible: boolean; sala?: boolean }[] = [];
      const B = this.burbujas, bo = B ? B.de(c.entity) : -1;
      for (const h of this.ctx.conns) {
        if (h === c || h.vozUltima === undefined || now - h.vozUltima >= TICK_HZ) continue;
        if (this.ctx.opts.oye && !this.ctx.opts.oye(h.entity, c.entity)) continue; // a silenced or blocked voice takes no slot of the cap
        const mismaBurbuja = B !== null && bo >= 0 && B.de(h.entity) === bo; // the bubble is the room: heard whatever the distance
        hablantes.push({ id: h.entity, x: fxToFloat(X[h.entity]), z: fxToFloat(Z[h.entity]), escenario: this.ctx.opts.escenario?.(h.entity) ?? false, visible: mismaBurbuja || visible.includes(h.entity), sala: mismaBurbuja });
      }
      const oyente = { x: fxToFloat(X[c.entity]), z: fxToFloat(Z[c.entity]) };
      o = c.vozOidas = { tick: now, considerados: new Set(hablantes.map((h) => h.id)), elegidas: new Set(elegirVoces(oyente, hablantes, VOZ_TOPE, VOZ_RADIO_M)) };
    }
    return o.elegidas.has(e);
  }
}
