// Who a connection is: a guest token, an agent's ticket (ours or an outside one) or a world pass, and what follows from it.
import type { ServerRuntime } from "../../feature/src/index.ts";
import { encodeIdentity, encodeCondiciones } from "../../net/src/index.ts";
import type { Condiciones } from "./condiciones.ts";
import type { Conn } from "./conexion.ts";
import { agenteDe, emitir, nombreDe, nuevoId, today, verificar, verificarAgente } from "./identidad.ts";
import type { Who } from "./identidad.ts";
import type { InstanceOptions } from "./opciones.ts";
import { soltarAnteriores, soltarOcultas } from "./pestanas.ts";
import type { PestanasContexto } from "./pestanas.ts";
import type { Puerta } from "./puerta.ts";
import type { Sitios } from "./sitios.ts";

export type IdentificarContexto = {
  readonly opts: InstanceOptions;
  readonly byEntity: readonly (Conn | undefined)[];
  readonly features: Pick<ServerRuntime, "identify" | "adoptar">;
  readonly puerta: Puerta;
  readonly condiciones: Condiciones;
  readonly sitios: Sitios;
  readonly pestanas: PestanasContexto;
};

/** I1/P4/H3b: who a connection is, once. `token` = the guest token it kept ("" = none) or an agent ticket; `pase` = the
 * numinia.com world pass it brought, if any (H3b). With a pass the world's `credencial` may name the person (their
 * numinia.com id, name and roles) instead of the guest; the guest token is still answered, so the browser keeps it.
 * The wire carries it in PASE (net, type 12), sent before IDENTITY; the message handler (conectar.ts) hands it over here. */
export function identificar(ctx: IdentificarContexto, entity: number, token: string, pase?: string): void {
  const conn = ctx.byEntity[entity];
  if (!conn || conn.who || !ctx.opts.identitySign) return;
  const sign = ctx.opts.identitySign, day = today(ctx.opts.now?.());
  if (token.startsWith("a1.")) { // P4: an AI inhabitant; its name comes from the world and always says « · IA»
    const ag = ctx.opts.agentes, id = ag ? verificarAgente(ag.sign, token, day) : null, nombre = id ? ag!.nombre(id) : null;
    if (!id || !nombre) { conn.bad++; ctx.opts.log?.(`[agentes] billete de agente rechazado (${id ? `«${id}» no es habitante de este mundo` : "firma o fecha"})`); ctx.opts.billeteRechazado?.(entity); return; }
    conn.who = agenteDe(id, nombre);
    ctx.puerta.admitir(conn);
    conn.transport.send(encodeIdentity({ token, id: conn.who.id, nombre: conn.who.nombre }), true);
    ctx.features.identify(entity, conn.enlace);
    return;
  }
  if (token.startsWith("a2.")) { // ADR-080: an outside agent signs with its own key; the world lists the public one
    const r = ctx.opts.externos?.verificar(token, conn.anfitrion) ?? null;
    if (!r) { conn.bad++; if (!ctx.opts.externos) ctx.opts.log?.("[agentes] billete de agente de fuera rechazado (este servidor no tiene puerta para agentes)"); ctx.opts.billeteRechazado?.(entity); return; }
    conn.who = agenteDe(r.id, r.nombre);
    ctx.puerta.admitir(conn);
    conn.transport.send(encodeIdentity({ token: "", id: conn.who.id, nombre: conn.who.nombre }), true); // the ticket is never echoed
    ctx.features.identify(entity, conn.enlace);
    return;
  }
  const ok = token ? verificar(sign, token, day) : null;
  const id = ok?.id ?? nuevoId(ctx.opts.random ?? Math.random);
  const invitado: Who = { id, nombre: nombreDe(id) };
  // a pass the world accepts replaces the guest (same person on two devices = one person); one it refuses leaves the guest
  const persona = pase !== undefined && ctx.opts.credencial ? ctx.opts.credencial(entity, pase, invitado) : null;
  if (!ok && !persona && ctx.opts.nuevaIdentidad?.(entity) === false) return; // A05-M4: this address has been given too many: no token, no way in
  if (!ok) conn.nacida = id;
  if (persona && ok && persona.id !== id) ctx.features.adoptar(id, persona.id); // identidad/i1: what the guest had here is theirs now (once)
  conn.who = persona ?? invitado;
  if (persona) conn.invitado = id;
  ctx.puerta.admitir(conn);
  const { acepto: _soloServidor, ...publico } = conn.who; // condiciones/w5: what the pass said about acceptances stays on the server
  conn.transport.send(encodeIdentity({ token: ok && !ok.renovar ? token : emitir(sign, id, day), ...publico }), true);
  ctx.features.identify(entity, conn.enlace);
  if (conn.reanuda) soltarAnteriores(ctx.pestanas, conn); // U1R: the same person came back: the older connection of this identity (a ghost, if its socket has not noticed yet) is let go
  else soltarOcultas(ctx.pestanas, conn); // a plain new tab: the same person's older tab that sits hidden in the background is let go too (see soltarOcultas)
  if (conn.reanuda) ctx.sitios.volverAlSitio(conn); // Sesión: and they stand where the server last had them, not at a new spawn point
  if (ctx.opts.condiciones?.activa) conn.transport.send(encodeCondiciones(ctx.opts.condiciones.estado(conn.who, true)), true); // condiciones/c2: the offer, by itself, once identified
  if (ctx.condiciones.cerrada(conn) && !conn.enlace) ctx.condiciones.avisarLeyendo(conn, true); // condiciones/c5: and everybody else sees them inside a bubble (no one if they accepted before)
}
