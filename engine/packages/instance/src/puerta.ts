// The door: who has connected and not yet said who it is (`exigirIdentidad`), and the step from there into the world.
import type { ServerRuntime } from "../../feature/src/index.ts";
import type { Conn } from "./conexion.ts";
import type { InstanceOptions } from "./opciones.ts";

export type PuertaContexto = {
  readonly opts: InstanceOptions;
  features(): Pick<ServerRuntime, "join">; // asked each time: the runtime is built after the door
  entra(c: Conn): void;                    // into `conns`
  enviarLectores(c: Conn): void;
};

export class Puerta {
  private readonly ctx: PuertaContexto;
  constructor(ctx: PuertaContexto) { this.ctx = ctx; }
  /** By entity → the clock (ms) when they arrived. They hold a place and an entity. */
  private readonly espera = new Map<number, { conn: Conn; desde: number }>();
  retener(entity: number, conn: Conn, desde: number): void { this.espera.set(entity, { conn, desde }); }
  has(entity: number): boolean { return this.espera.has(entity); }
  delete(entity: number): boolean { return this.espera.delete(entity); }
  values(): IterableIterator<{ conn: Conn; desde: number }> { return this.espera.values(); }
  unir(conn: Conn): void {
    this.ctx.features().join(conn.entity, conn.enlace); // catalog + shared state, only if this instance runs features
    if (this.ctx.opts.condiciones?.activa && !conn.enlace) this.ctx.enviarLectores(conn); // condiciones/c5: who is inside a bubble right now (usually nobody: then nothing is sent)
  }
  /** It has just said who it is: from the door into the world (what `connect` does at once when identity is not required). */
  admitir(conn: Conn): void {
    if (!this.espera.delete(conn.entity)) return;
    this.ctx.entra(conn);
    this.unir(conn);
    this.ctx.opts.alEntrar?.(conn.entity);
  }
  /** How many connections are at the door. They take a place: the host counts them against the world's limit. */
  get size(): number { return this.espera.size; }
  /** Who has been at the door longer than `ms` without saying who they are, for the host to close. */
  caducada(t: number, ms: number): number[] {
    const out: number[] = [];
    for (const [e, p] of this.espera) if (t - p.desde > ms) out.push(e);
    return out;
  }
}
