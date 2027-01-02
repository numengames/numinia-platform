// roles-pases (H3b, ia-organizacion): the numinia.com passes of the people and organization AIs now connected — checked at
// join, renewed in mid-session, told to the «ia» feature, forgotten when they leave or run out. Memory only.
import type { ServerApi } from "../../feature/src/index.ts";
import type { Who } from "../../instance/src/index.ts";
import { agenteDe, nombreDe } from "../../instance/src/identidad.ts";
import { PERMISOS, tiene } from "./roles.ts";
import type { Acceso } from "./roles.ts";
import { FORMA_DEFECTO, RADIO_DEFECTO_M, verificarPase } from "./pase.ts";
import type { Pase } from "./pase.ts";
import type { OpcionesRoles } from "./roles-mundo.ts";

export const RENOVAR_MIN_MS = 1000; // an AI may renew its pass at most once a second (a signature check each)

export type ContextoPases = {
  o: Pick<OpcionesRoles, "pase" | "habitante">;
  ahora: () => number;
  log: (line: string) => void;
  emisor: string;                                       // who signs the passes: what people read about theirs names it
  porCerrar: { e: number; motivo: string }[];           // connections the world closes on its next tick
  api: () => ServerApi | null;                          // null until the feature has started
  accesoDe: (id: string | undefined) => Acceso;         // what someone may do, passes included
};

export function crearPases(c: ContextoPases) {
  const { o, ahora, log, emisor, porCerrar, accesoDe } = c;
  // H3b: a person who came with numinia.com's pass: what the pass says REPLACES what this world holds for them (never adds);
  // an owner by /dueño stays an owner. Kept while they are connected (the pass is not looked at again inside the session).
  const pases = new Map<string, { pase: Pase; acceso: Acceso }>();   // person id (the pass's `sub`) -> their pass
  const deEntidad = new Map<number, string>();                       // entity -> person id, to forget a pass when the last device leaves
  const pendientes = new Map<number, string>();                      // entity -> why its pass was refused (told once, at identify)
  // ia-organizacion: an AI of a numinia.com organization comes with a pass (kind "agent") and lives only while it is valid.
  const pasesIA = new Map<string, Pase>();                              // agent sub (a_…) -> its latest pass
  const vidaIA = new Map<number, { sub: string; exp: number; ult: number; cerrando?: true }>(); // entity -> pass end (s) and last renewal (ms)
  /** What came of the entry passes this world received since it started (public in /status: counts and the verifier's short reason,
   * one of `MotivoPase`'s closed words, never a token). Only `credencial` counts: an organization AI's mid-session `renovar` answers
   * its bridge directly and is not an entry. */
  const cuentaPases: { recibidos: number; aceptados: number; rechazados: number; ultimoMotivo: string | null } = { recibidos: 0, aceptados: 0, rechazados: 0, ultimoMotivo: null };
  /** The world's side of a pass (Instance `credencial`): checks it; a good one names the person, a bad one leaves the guest
   * and queues one line saying why (the chat shows it right after identify). Without a configured key: passes are ignored. */
  const credencial = (entity: number, token: string, invitado: Who): Who | null => {
    if (!o.pase) return null;
    cuentaPases.recibidos++;
    const v = verificarPase(token, o.pase, Math.floor(ahora() / 1000));
    if (!v.ok) { cuentaPases.rechazados++; cuentaPases.ultimoMotivo = v.motivo; pendientes.set(entity, v.texto); log(`[pase] rechazado para ${invitado.id}: ${v.motivo}`); return null; }
    cuentaPases.aceptados++;
    const p = v.pase;
    if (p.kind === "agent") { // an organization's AI: not a person, no member list, ends with its pass
      for (const [e, x] of vidaIA) if (x.sub === p.sub && !x.cerrando) { x.cerrando = true; porCerrar.push({ e, motivo: "esta IA ha entrado desde otro sitio" }); } // one connection per agent
      pasesIA.set(p.sub, p); vidaIA.set(entity, { sub: p.sub, exp: p.exp, ult: ahora() });
      log(`[pase] ${p.sub} («${p.nombre ?? "IA"}», IA de la organización ${p.org}) entra ${p.state}, ${p.permisos.length} permisos, el pase vale hasta dentro de ${Math.max(0, p.exp - Math.floor(ahora() / 1000))} s`);
      return agenteDe(p.sub, p.nombre ?? "IA");
    }
    pases.set(p.sub, { pase: p, acceso: p.dueno ? { permisos: new Set(PERMISOS), altura: Number.POSITIVE_INFINITY, dueno: true } : { permisos: new Set(p.permisos), altura: p.altura, dueno: false } });
    deEntidad.set(entity, p.sub);
    log(`[pase] ${p.sub} entra con su pase de ${emisor} (${p.dueno ? "dueño" : `altura ${p.altura}`}, ${p.permisos.length} permisos)`);
    return { id: p.sub, nombre: p.nombre ?? nombreDe(p.sub), ...(p.acepto ? { acepto: p.acepto } : {}) }; // condiciones/w5: the signed pass vouches for these acceptances
  };
  /** A fresh pass in mid-session for an organization AI (Instance `renovarPase`): same agent, world and organization, never older
   * than the one held. Applies its permissions at once (asleep = no building). null = done, else why not. */
  const renovar = (entity: number, token: string): string | null => {
    const vida = vidaIA.get(entity), actual = vida ? pasesIA.get(vida.sub) : undefined;
    if (!vida || !actual || !o.pase) return "esta conexión no entró con un pase de IA de organización";
    if (ahora() - vida.ult < RENOVAR_MIN_MS) return "renovaciones demasiado seguidas";
    const v = verificarPase(token, o.pase, Math.floor(ahora() / 1000));
    if (!v.ok) return `pase rechazado (${v.motivo})`;
    const p = v.pase;
    if (p.kind !== "agent" || p.sub !== vida.sub || p.org !== actual.org || p.aud !== actual.aud) return "el pase nuevo es de otro agente, mundo u organización";
    if (p.iat < actual.iat) return "el pase nuevo es más viejo que el que ya tiene";
    vida.exp = p.exp; vida.ult = ahora(); pasesIA.set(vida.sub, p);
    if (p.state !== actual.state || p.permisos.join() !== actual.permisos.join()) log(`[pase] ${p.sub} pasa a ${p.state} (${p.permisos.join(", ") || "sin permisos"})`);
    const api = c.api();
    if (api) for (const e of vidaIA.keys()) if (vidaIA.get(e)?.sub === vida.sub) { api.emit("cambio", { quien: e }, "server"); publicarIA(api, e, `ia-${vida.sub}`); } // objetos tells it again whether it builds; the public card follows
    return null;
  };
  /** ia-visible S3: tell the «ia» feature what everybody may know about this AI (state, who answers for it, whether it builds) and which house avatar its pass picks (-1 = none: the house robot, S2). Every
   * AI gets it: one with a pass carrying an `ia` block says who answers; any other (an inhabitant, an outside agent) is active, nobody listed. */
  const publicarIA = (a: ServerApi, e: number, id: string): void => {
    const p = pasesIA.get(id.slice(3)), r = p?.ia?.responde, h = o.habitante?.(id.slice(3));
    a.emit("ia", { quien: e, estado: p?.state ?? "activa", comunidad: r?.comunidad ?? "", nombre: r?.nombre ?? "", cartera: r?.cartera ?? "", construye: tiene(accesoDe(id), "construir"), cuerpo: p?.ia?.cuerpo?.modelo ?? -1, ...(h ? { escalon: h.escalon, modelo: h.modelo ?? "" } : {}), ...(h?.apariencia ? { cuerpoSha: h.apariencia.modelo, cuerpoEscala: h.apariencia.escala ?? 1 } : {}), ...(h?.objeto ? { cuerpoObjeto: h.objeto } : {}) }, "server");
    const b = p?.ia?.burbuja; // ia-llamar S8: its bubble (the pass's, or the house one)
    a.emit("iaBurbuja", { quien: e, forma: b?.forma ?? FORMA_DEFECTO, radio: b?.radio ?? RADIO_DEFECTO_M, visible: b?.visible ?? "al-acercarte" }, "server");
    const l = p?.ia?.llamada; // ia-llamar S10: how it is called (the pass's block, or the house default)
    a.emit("iaLlamada", { quien: e, nombre: l?.nombre ?? true, barra: l?.barra ?? true, boton: l?.boton ?? true, soloDentro: l?.solo_dentro ?? true, frase: l?.frase ?? "" }, "server");
  };
  /** A pass that was refused: say why, once. */
  const contarRechazo = (e: number, avisar: (e: number, texto: string) => void): void => {
    const rechazo = pendientes.get(e);
    if (rechazo) { pendientes.delete(e); avisar(e, rechazo); }
  };
  /** A connection closed: its refusal and, with the last device of that person or agent, its pass. */
  const salir = (e: number): void => {
    pendientes.delete(e);
    const vida = vidaIA.get(e); vidaIA.delete(e);
    if (vida && ![...vidaIA.values()].some((x) => x.sub === vida.sub)) pasesIA.delete(vida.sub);
    const sub = deEntidad.get(e); deEntidad.delete(e);
    if (sub && ![...deEntidad.values()].includes(sub)) pases.delete(sub); // the last device of that person left
  };
  /** Every tick: take out the organization AIs whose pass has run out. */
  const caducar = (sacar: (e: number, motivo: string) => void): void => {
    const t = Math.floor(ahora() / 1000); // an organization AI lives only while its pass is valid: no fresh PASE by `exp` = out (4003)
    for (const [e, x] of vidaIA) if (!x.cerrando && t >= x.exp) { x.cerrando = true; sacar(e, `Tu pase de IA ha caducado y no llegó otro: vuelve a pedirlo a ${emisor}.`); log(`[pase] ${x.sub} sale: su pase caducó sin renovar`); }
  };

  return { pases, pasesIA, cuentaPases, credencial, renovar, publicarIA, contarRechazo, salir, caducar };
}
