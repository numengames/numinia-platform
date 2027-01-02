// Where each person was last safe (D-045: back from the void) and the memory of it for whoever comes back (in memory and,
// across restarts, in the world's storage). Only spots the server itself accepted: never anything a client sent.
import { fx, fxToFloat } from "../../core/src/index.ts";
import { onFloor } from "../../sim/src/index.ts";
import type { SimState } from "../../sim/src/index.ts";
import type { FeatureStorage } from "../../feature/src/index.ts";
import type { Conn } from "./conexion.ts";
import { RECUERDO_TICKS, SITIO_VALE_MS, SITIO_MIN_M, SITIO_FICHERO } from "./opciones.ts";
import type { InstanceOptions, Suelo, Vuelta } from "./opciones.ts";

type Punto = { x: number; y: number; z: number };

export type SitiosContexto = {
  readonly sim: SimState;
  readonly topes: { readonly seguroCada: number; readonly sitioCada: number; readonly recuerdoMax: number }; // ticks, ticks, people (limits.json)
  readonly opts: InstanceOptions;
  readonly conns: readonly Conn[]; // in join order
  readonly byEntity: readonly (Conn | undefined)[];
  sueloEfectivo(): Suelo | null;
  pendiente(entity: number): boolean; // already on its way back
  devolver(entity: number, q: Punto, motivo: Vuelta["motivo"]): void; // queue the order that puts it there (Q16.16)
  teletransportar(entity: number, cerca: Punto, o: { radios?: readonly number[]; caida?: number }): Punto | null;
};

export class Sitios {
  private readonly ctx: SitiosContexto;
  private readonly seguro: Int32Array; private readonly tieneSeguro: Uint8Array;
  /** Sesión: id of a person → the last safe spot the SERVER accepted for them when their connection ended (never anything a client sent). Read only by a reconnection. */
  private readonly recuerdo = new Map<string, { x: number; y: number; z: number; tick: number }>();
  /** Sesión (reinicio): the spots kept in storage (id → Q16.16 spot and the wall-clock ms it was kept at) and, for the people connected now, the last one written. */
  private readonly sitiosDuraderos = new Map<string, { x: number; y: number; z: number; t: number }>();
  private readonly sitioEscrito = new Map<number, { x: number; z: number }>();
  private avisado = false;
  constructor(ctx: SitiosContexto) {
    this.ctx = ctx;
    this.seguro = new Int32Array(ctx.opts.capacity * 3); this.tieneSeguro = new Uint8Array(ctx.opts.capacity);
  }
  /** D-045: where you appear is safe (if it is over the world's minimum); the entity number forgets its previous owner's spot. */
  estrenar(entity: number): void { this.tieneSeguro[entity] = 0; this.guardarSeguro(entity); }
  /** The entity number is free again: no spot passes on to whoever takes it. */
  soltar(entity: number): void { this.tieneSeguro[entity] = 0; }
  /** The connection is gone: what was last written for it is not compared with the next one. */
  sinEscribir(entity: number): void { this.sitioEscrito.delete(entity); }
  /** D-045: every half second, keep each safe spot; under the floor, order the return. Call it once per tick. */
  asegurar(): void {
    if (this.ctx.sim.tick % this.ctx.topes.seguroCada !== 0) return;
    const s = this.ctx.sim, suelo = this.ctx.sueloEfectivo(), min = suelo ? fx(suelo.minimo) : null;
    for (const c of this.ctx.conns) {
      if (min !== null && s.tf.cols.y[c.entity] < min) this.volverASeguro(c.entity, "caida");
      else this.guardarSeguro(c.entity);
    }
  }
  /** Sesión (reinicio): each person's spot reaches the storage every SITIO_CADA ticks (staggered by entity), if they moved. Call it once per tick. */
  escribirPeriodico(): void {
    if (!this.ctx.opts.storage) return;
    for (const c of this.ctx.conns) {
      const id = c.who?.id;
      if (!id || c.who?.ia || c.enlace || (this.ctx.sim.tick + c.entity) % this.ctx.topes.sitioCada !== 0 || !this.tieneSeguro[c.entity]) continue;
      const w = this.sitioEscrito.get(c.entity), x = this.seguro[c.entity * 3], z = this.seguro[c.entity * 3 + 2];
      if (!w || Math.hypot(fxToFloat(x - w.x), fxToFloat(z - w.z)) >= SITIO_MIN_M) this.escribirSitio(id, c.entity);
    }
  }
  /** Keep where this avatar stands as its safe spot, if it stands on a floor at or over the world's minimum. */
  guardarSeguro(e: number): void {
    const s = this.ctx.sim;
    if (!onFloor(s, e)) return;
    const y = s.tf.cols.y[e];
    const suelo = this.ctx.sueloEfectivo();
    if (suelo && y < fx(suelo.minimo)) return;
    this.seguro[e * 3] = s.tf.cols.x[e]; this.seguro[e * 3 + 1] = y; this.seguro[e * 3 + 2] = s.tf.cols.z[e]; this.tieneSeguro[e] = 1;
  }
  /** Where a return would put this avatar (Q16.16), or null: the world's fixed point when it says `siempre` or when no
   * safe spot is known yet; else the last safe spot. A point under the world's minimum is never used (no loop). */
  private destinoSeguro(e: number): { x: number; y: number; z: number } | null {
    const suelo = this.ctx.sueloEfectivo(), v = suelo?.vuelta, min = suelo ? fx(suelo.minimo) : -Infinity;
    const fijo = v && [v.x, v.y, v.z].every(Number.isFinite) && fx(v.y) >= min ? { x: fx(v.x), y: fx(v.y), z: fx(v.z) } : null;
    if (fijo && (v!.siempre || !this.tieneSeguro[e])) return fijo;
    if (this.tieneSeguro[e]) return { x: this.seguro[e * 3], y: this.seguro[e * 3 + 1], z: this.seguro[e * 3 + 2] };
    return fijo;
  }
  /** D-045: queue the order that puts a connected avatar back on its safe spot at the next step (recorded in the replay).
   * Returns false when it is gone, already on its way, or there is nowhere safe to go (said once in the log). */
  volverASeguro(entity: number, motivo: Vuelta["motivo"] = "pedido"): boolean {
    const s = this.ctx.sim;
    if (!this.ctx.byEntity[entity] || !s.world.alive[entity] || !s.tf.has[entity] || this.ctx.pendiente(entity)) return false;
    const d = this.destinoSeguro(entity);
    if (!d) { if (!this.avisado) { this.avisado = true; this.ctx.opts.log?.("[suelo] no hay sitio seguro al que volver (ni última posición ni «vuelta» en entorno.json)"); } return false; }
    this.ctx.devolver(entity, d, motivo);
    return true;
  }

  /** Sesión: keep where this person stands (the last safe spot the server itself accepted: on a floor, over the world's minimum) for `RECUERDO_TICKS`.
   * People only (no AI, no visit by link). Not when another connection of the same person is still here, unless `aunqueEsteOtra`. */
  recordarSitio(c: Conn, aunqueEsteOtra = false): void {
    const id = c.who?.id;
    if (!id || c.who?.ia || c.enlace) return;
    if (!aunqueEsteOtra && this.ctx.conns.some((o) => o !== c && !o.enlace && o.who?.id === id)) return;
    const e = c.entity;
    this.guardarSeguro(e);
    if (!this.tieneSeguro[e]) return;
    this.recuerdo.delete(id); // re-inserted last: the Map's first key is always the oldest
    this.recuerdo.set(id, { x: this.seguro[e * 3], y: this.seguro[e * 3 + 1], z: this.seguro[e * 3 + 2], tick: this.ctx.sim.tick });
    if (this.recuerdo.size > this.ctx.topes.recuerdoMax) this.recuerdo.delete(this.recuerdo.keys().next().value!);
    this.escribirSitio(id, e);
  }
  /** Sesión (reinicio): the spot `e` keeps (the last safe one) goes to storage under their id, newest last; at most RECUERDO_MAX people (the oldest go). Nothing without storage. */
  private escribirSitio(id: string, e: number): void {
    const st = this.ctx.opts.storage; if (!st || !this.tieneSeguro[e]) return;
    const v = { x: this.seguro[e * 3], y: this.seguro[e * 3 + 1], z: this.seguro[e * 3 + 2], t: (this.ctx.opts.now ?? Date.now)() };
    this.sitiosDuraderos.delete(id); this.sitiosDuraderos.set(id, v);
    st.record(SITIO_FICHERO, 1, { op: "k", key: id, value: v });
    this.sitioEscrito.set(e, { x: v.x, z: v.z });
    while (this.sitiosDuraderos.size > this.ctx.topes.recuerdoMax) { const viejo = this.sitiosDuraderos.keys().next().value!; this.sitiosDuraderos.delete(viejo); st.record(SITIO_FICHERO, 1, { op: "kd", key: viejo }); }
  }
  /** Sesión (reinicio): what the storage kept of the spots at start-up. What is out of the window, or does not read, is dropped (and forgotten in the file). */
  cargarSitios(): void {
    const st = this.ctx.opts.storage; if (!st) return;
    let g: ReturnType<FeatureStorage["load"]> = null;
    try { g = st.load(SITIO_FICHERO); } catch { return; }
    if (!g) return;
    const ahora = (this.ctx.opts.now ?? Date.now)(), buenos: [string, { x: number; y: number; z: number; t: number }][] = [];
    for (const [id, raw] of g.store) {
      const v = raw as { x?: unknown; y?: unknown; z?: unknown; t?: unknown } | null;
      const ok = !!v && [v.x, v.y, v.z, v.t].every((n) => typeof n === "number" && Number.isFinite(n)) && Number.isInteger(v.x) && Number.isInteger(v.y) && Number.isInteger(v.z) && ahora - (v.t as number) <= SITIO_VALE_MS && (v.t as number) <= ahora + SITIO_VALE_MS;
      if (ok) buenos.push([id, v as { x: number; y: number; z: number; t: number }]); else st.record(SITIO_FICHERO, 1, { op: "kd", key: id });
    }
    buenos.sort((a, b) => a[1].t - b[1].t);
    for (const [id, v] of buenos) this.sitiosDuraderos.set(id, v);
    while (this.sitiosDuraderos.size > this.ctx.topes.recuerdoMax) { const viejo = this.sitiosDuraderos.keys().next().value!; this.sitiosDuraderos.delete(viejo); st.record(SITIO_FICHERO, 1, { op: "kd", key: viejo }); }
  }
  /** Sesión (reinicio): write now the spot of everybody connected (people only). The host calls it when it is told to stop, before it flushes the storage. */
  guardarSitios(): void {
    for (const c of this.ctx.conns) {
      const id = c.who?.id; if (!id || c.who?.ia || c.enlace) continue;
      this.guardarSeguro(c.entity); this.escribirSitio(id, c.entity);
    }
  }
  /** The spot kept of one person (their last safe place), or undefined. */
  sitioDe(id: string): { x: number; y: number; z: number } | undefined {
    const r = this.sitiosDuraderos.get(id) ?? this.recuerdo.get(id);
    return r && { x: fxToFloat(r.x), y: fxToFloat(r.y), z: fxToFloat(r.z) };
  }
  /** Forget where one person was, in memory and in the file. */
  olvidarSitio(id: string): void {
    this.recuerdo.delete(id); this.sitiosDuraderos.delete(id);
    this.ctx.opts.storage?.record(SITIO_FICHERO, 1, { op: "kd", key: id });
    this.ctx.opts.storage?.purgar?.(SITIO_FICHERO);
  }
  /** Sesión: a person who said they are coming back stands again where the server last had them, if that was within the window and a free spot is
   * still there (`teletransportar`); otherwise they stay at the spawn point the world authorises. Never reads a position from the client. */
  volverAlSitio(conn: Conn): void {
    const id = conn.who?.id;
    if (!id || conn.who?.ia || conn.enlace) return;
    let r = this.recuerdo.get(id);
    this.recuerdo.delete(id);
    if (r && this.ctx.sim.tick - r.tick > RECUERDO_TICKS) r = undefined;
    const d = this.sitiosDuraderos.get(id); // a server that restarted has no memory, only what it wrote: that is the same spot, kept for longer
    if (d) this.sitiosDuraderos.delete(id);
    if (!r && d && (this.ctx.opts.now ?? Date.now)() - d.t <= SITIO_VALE_MS) r = { x: d.x, y: d.y, z: d.z, tick: this.ctx.sim.tick };
    const olvidar = () => { if (d) this.ctx.opts.storage?.record(SITIO_FICHERO, 1, { op: "kd", key: id }); }; // used or out of the window: it is not kept twice
    if (!r) return void olvidar();
    const suelo = this.ctx.sueloEfectivo();
    if (suelo && r.y < fx(suelo.minimo)) return void olvidar();
    const p = this.ctx.teletransportar(conn.entity, { x: fxToFloat(r.x), y: fxToFloat(r.y), z: fxToFloat(r.z) }, { radios: [0, 1, 2], caida: 1 });
    if (p) { this.tieneSeguro[conn.entity] = 0; this.guardarSeguro(conn.entity); this.escribirSitio(id, conn.entity); this.ctx.opts.log?.(`[reconexión] ${id} vuelve a su sitio`); }
    else olvidar();
  }

}
