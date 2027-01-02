// The gate of the world's conditions of entry, per connection: who is held, what they are told and who sees them reading.
// The rules (which points, which versions) are the server's (`opts.condiciones`).
import { encodeCondiciones, encodeLeyendo, LEYENDO_POR_MENSAJE } from "../../net/src/index.ts";
import type { Conn } from "./conexion.ts";
import type { InstanceOptions, PuertaStats } from "./opciones.ts";

export type CondicionesContexto = {
  readonly opts: InstanceOptions;
  readonly conns: readonly Conn[]; // in join order
  readonly byEntity: readonly (Conn | undefined)[];
};

export class Condiciones {
  private readonly ctx: CondicionesContexto;
  constructor(ctx: CondicionesContexto) { this.ctx = ctx; }
  readonly puertaStats: PuertaStats = { entradas: 0, funciones: 0, voz: 0, aceptaciones: 0, malas: 0, leyendoBytes: 0, empujes: 0 };
  /** condiciones/w4: the text of the conditions changed (a new version of the community's norms): offer it again, with its text, to everyone
   * still behind the gate (their bubble starts over with the new one). Who is already inside is told nothing. Gate off = nothing. */
  ofrecerCondiciones(): void {
    const p = this.ctx.opts.condiciones;
    if (!p?.activa) return;
    for (const c of this.ctx.conns) if (c.who && this.cerrada(c)) c.transport.send(encodeCondiciones(p.estado(c.who, true)), true);
  }
  /** funciones/f1: the gate's answer about this connection; one let in by the switch (`dentro`) is told «open» whatever it has accepted. */
  estadoDe(conn: Conn, conCapas: boolean) {
    const e = this.ctx.opts.condiciones!.estado(conn.who ?? null, conCapas);
    return conn.dentro && !e.abierta ? { ...e, abierta: true } : e;
  }
  /** funciones/f1: the world's gate was just switched (the server already changed `condiciones.activa`). Off: whoever was reading the norms
   * is let in (their bubble goes for everybody) and each identified page is told the gate is open. On: everybody connected and identified
   * stays in without accepting (nobody already inside is put out; only who arrives afterwards is asked) and is told nothing. */
  puertaCambiada(activa: boolean): void {
    const p = this.ctx.opts.condiciones;
    if (!p) return;
    if (activa) { for (const c of this.ctx.conns) if (c.who && !c.admitido) { c.admitido = true; c.dentro = true; } return; }
    for (const c of this.ctx.conns) {
      if (c.leyendo) this.avisarLeyendo(c, false);
      if (c.who) c.transport.send(encodeCondiciones(p.estado(c.who, false)), true);
    }
  }
  /** condiciones/c2: is this entity held behind the gate? (see `cerrada`; uploads ask it too.) Not connected = false. */
  puertaCerrada(entity: number): boolean { const c = this.ctx.byEntity[entity]; return !!c && this.cerrada(c); }
  /** condiciones/c2: the gate. True while this connection has not been let through: the world's gate is on, it is not an AI
   * inhabitant/agent (they hold a signed ticket and have no bubble to click), and it has not accepted every mandatory norm of the
   * current version. Not identified yet = closed (the acceptance is kept by who). Off or no gate = always false, one comparison.
   * Once open a connection stays open (w4: even if the community publishes a newer text meanwhile; it applies to whoever arrives later). */
  cerrada(conn: Conn): boolean {
    const p = this.ctx.opts.condiciones;
    if (!p?.activa || conn.admitido) return false;
    const w = conn.who;
    if (w && (w.ia || p.abierta(w))) { conn.admitido = true; return false; }
    return true;
  }
  /** condiciones/c5: tell everybody else that this person starts (`true`) or stops (`false`) reading the norms: ONE 4-byte message each way, only on
   * the change, so a world pays nothing per tick and a world whose gate is off sends nothing. The person already knows (the bubble is theirs). */
  avisarLeyendo(conn: Conn, leyendo: boolean): void {
    if (leyendo === !!conn.leyendo) return;
    conn.leyendo = leyendo ? true : undefined;
    const b = encodeLeyendo([{ entidad: conn.entity, leyendo }])!;
    for (const c of this.ctx.conns) if (c !== conn && !c.enlace) { c.transport.send(b, true); this.puertaStats.leyendoBytes += b.length; }
  }
  /** condiciones/c5: the people inside a bubble now, to one who has just connected (in frames of LEYENDO_POR_MENSAJE). Nobody reading = nothing sent. */
  enviarLectores(para: Conn): void {
    const l = this.ctx.conns.filter((c) => c.leyendo && c !== para).map((c) => ({ entidad: c.entity, leyendo: true }));
    for (let i = 0; i < l.length; i += LEYENDO_POR_MENSAJE) { const b = encodeLeyendo(l.slice(i, i + LEYENDO_POR_MENSAJE))!; para.transport.send(b, true); this.puertaStats.leyendoBytes += b.length; }
  }
  /** condiciones/c5: is this entity inside the bubble, reading the norms (the others were told so)? An exemption for everything that
   * would touch them while they cannot answer: nothing pushes or hits someone who is still reading. */
  leyendoNormas(entity: number): boolean { return !!this.ctx.byEntity[entity]?.leyendo; }
}
