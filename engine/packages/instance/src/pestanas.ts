// The older connections of a person who is here again: which ones the host is asked to close. Never an AI or a visit by link.
import type { Conn } from "./conexion.ts";
import type { InstanceOptions } from "./opciones.ts";

export type PestanasContexto = {
  readonly opts: InstanceOptions;
  readonly conns: readonly Conn[]; // in join order
  recordarSitio(c: Conn, aunqueEsteOtra: boolean): void;
};

/** U1R: ask the host to close every OTHER connection of the same identity as `conn` (people only: an AI's second connection is handled by its own ticket rules;
 * a visit by link has no avatar). Only a connection that SAID it is a reconnection gets here: two plain tabs of one browser still coexist, as ever. */
export function soltarAnteriores(ctx: PestanasContexto, conn: Conn): void {
  const id = conn.who?.id;
  if (!id || conn.who?.ia || conn.enlace) return;
  for (const c of [...ctx.conns]) { // a copy: a host that closes synchronously removes it from the list
    if (c === conn || c.enlace || !c.who || c.who.ia || c.who.id !== id) continue;
    ctx.opts.log?.(`[reconexión] ${id} volvió: se suelta su conexión anterior (entidad ${c.entity})`);
    ctx.recordarSitio(c, true); // Sesión: a ghost still holds the spot the server accepted last
    ctx.opts.reemplazar?.(c.entity);
  }
}

/** A person's older tab that went to the background (the headset's previous tab, a PC tab behind another) stands in the world as a still avatar
 * for everyone until its heartbeat is called silent (SILENCIO_OCULTA_MS, 2.5 minutes): the other player sees «a person standing still». When the same
 * identity opens a new tab, its older tabs that say they are hidden are let go at once. A tab that is still visible is never touched (two windows
 * side by side coexist, as ever); AIs and visits by link have their own rules. */
export function soltarOcultas(ctx: PestanasContexto, conn: Conn): void {
  const id = conn.who?.id;
  if (!id || conn.who?.ia || conn.enlace) return;
  for (const c of [...ctx.conns]) {
    if (c === conn || c.enlace || !c.who || c.who.ia || c.who.id !== id || c.latido?.oculta !== true) continue;
    ctx.opts.log?.(`[pestaña oculta] ${id} abrió otra pestaña: se suelta la anterior, oculta (entidad ${c.entity})`);
    ctx.opts.reemplazar?.(c.entity);
  }
}
/** The other order: the older tab reports «hidden» AFTER the new one joined (the page was still in front while the new tab loaded). It is let go when
 * a newer connection of the same identity is there and not hidden. */
export function soltarSiHayOtraVisible(ctx: PestanasContexto, conn: Conn): void {
  const id = conn.who?.id;
  if (!id || conn.who?.ia || conn.enlace) return;
  const i = ctx.conns.indexOf(conn);
  if (!ctx.conns.some((c, j) => j > i && !c.enlace && c.who && !c.who.ia && c.who.id === id && c.latido?.oculta !== true)) return;
  ctx.opts.log?.(`[pestaña oculta] ${id}: la pestaña pasó al fondo y hay otra más nueva a la vista: se suelta (entidad ${conn.entity})`);
  ctx.opts.reemplazar?.(conn.entity);
}
