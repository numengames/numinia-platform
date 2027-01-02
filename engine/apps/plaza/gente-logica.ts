// gente-logica: what the «Gente» panel works out without touching the DOM: who a person is now (by entity, or the one picked), and the
// nearby list's rows and summary. gente.ts hands over the roster, the friends and the page's knowledge in a context.
import type { Persona } from "../../features/teletransporte/client.ts";
import type { IAPublica } from "../../features/ia/feature.ts";
import { tx } from "../../packages/feature/src/idioma.ts";
import { buscar, claveDe, fusionar, type Amigo, type Conectado } from "./amigos.ts";
import { CERCA_VISTA_M, cosasCerca, metrosDichos, rumboDicho, type alrededorDe } from "./cerca-mundo.ts";
import { relacionGente, type FilaGente } from "./gente-cerca.ts";
import { cuentaGente, sinMarca } from "./gente-ia.ts";
import type { Elegido, Mirada, Res } from "./gente-comun.ts";

export type ContextoGente = {
  /** The server's «Gente» list as it is now. */
  gente(): readonly Persona[];
  mirada?: Mirada;
  ia(quien: number): IAPublica | null;
  amigos(): readonly Amigo[];
  ahora(): number;
};
export type Marcado = { quien: number | null; clave: string };

export const conectados = (c: ContextoGente): Conectado[] => c.gente().map((p) => ({ quien: p.quien, nombre: p.nombre, huella: p.huella || undefined, avatar: c.mirada?.avatar(p.quien)?.id ?? null }));
export const deConectado = (c: ContextoGente, p: Conectado): Elegido => ({ quien: p.quien, nombre: p.nombre, huella: p.huella, avatar: c.mirada?.avatar(p.quien) ?? (p.avatar ? { id: p.avatar, nombre: "" } : null), ia: c.ia(p.quien) });
/** Someone by entity: from the «Gente» list (with their tag) or, if they are not listed, by the name over their head. */
export const porQuien = (c: ContextoGente, quien: number): Elegido | null => {
  const p = c.gente().find((g) => g.quien === quien);
  if (p) return deConectado(c, { quien, nombre: p.nombre, huella: p.huella || undefined });
  const n = c.mirada?.nombre(quien);
  return n ? { quien, nombre: n, avatar: c.mirada?.avatar(quien) ?? null, ia: c.ia(quien) } : null;
};
/** The one picked, as it is now (a friend who just came in has an entity; one who left has none). */
export function actual(c: ContextoGente, elegido: Marcado | null): Elegido | null {
  if (!elegido) return null;
  const e = elegido;
  const f = fusionar(c.amigos(), conectados(c), c.ahora());
  const amigo = f.conectados.find((x) => x.amigo.clave === e.clave);
  if (amigo) return deConectado(c, amigo.persona);
  if (e.quien !== null) { const p = porQuien(c, e.quien); if (p) return p; }
  const off = c.amigos().find((a) => a.clave === e.clave);
  return off ? { quien: null, nombre: off.nombre, avatar: off.avatar ? { id: off.avatar, nombre: "" } : null } : null;
}
export const claveDeElegido = (amigos: readonly Amigo[], p: Elegido): string => { const a = buscar(amigos, p); return a ? a.clave : claveDe(p); };
export const noEsta = (p: Elegido): Res => ({ ok: false, why: tx(`${p.nombre} is not online right now.`, `${p.nombre} no está conectado ahora.`) });

/** The saved address book's existing threshold for the «nearby» badge. */
export const CERCA_M = 40;
/** A row's «where», from its distance in metres (null or undefined = unknown). */
export const donde = (d: number | null | undefined): string => d !== null && d !== undefined && d <= CERCA_M ? tx("nearby", "aquí cerca") : tx("in the world", "en el mundo");

// A08-M6: the same list holds people and things; a thing has no person behind it.
export type PersonaCerca = FilaGente & { clave: string; rumbo: string; persona: Elegido | null; quien: number; accion?: string | null };
export const respuesta = (t: PersonaCerca) => [t.nombre, t.metros === null ? tx("Unknown distance", "Sin distancia") : metrosDichos(t.metros), t.rumbo].filter(Boolean).join(", ");

/** The nearby list's rows: everyone connected, then the things around (`a` null = the page does not know what is around yet). */
export function filasCerca(c: ContextoGente, gente: readonly Conectado[], amistades: ReadonlySet<number>, a: ReturnType<typeof alrededorDe> | null, distancia: (quien: number) => number | null): PersonaCerca[] {
  const personas: PersonaCerca[] = gente.map(g => {
    const persona = deConectado(c, g), f = a?.figuras.find(x => x.id === g.quien);
    return { clave: String(g.quien), persona, quien: g.quien, nombre: persona.ia ? sinMarca(g.nombre) : g.nombre,
      relacion: relacionGente(!!persona.ia, amistades.has(g.quien)), metros: distancia(g.quien), rumbo: a && f ? rumboDicho(a, f.x, f.z) : "" };
  });
  const cosas: PersonaCerca[] = (a ? cosasCerca(a) : []).map(c => ({ ...c, persona: null, quien: -1,
    relacion: c.rol === "persona" ? tx("Character", "Personaje") : tx("Thing", "Cosa") }));
  return [...personas, ...cosas];
}

/** The list's one line: how many people and things, the nearest one and who is in the world but not listed. */
export function resumenCerca(visibles: readonly PersonaCerca[], mundo: { todos: number; listados: number }, idioma?: string): string {
  const personas = visibles.filter(p => p.persona), n = personas.filter(p => p.persona!.ia).length;
  const resto = mundo.todos - mundo.listados, cosas = visibles.length - personas.length;
  const primera = visibles.reduce<PersonaCerca | null>((m, p) => p.metros !== null && (!m || p.metros < m.metros!) ? p : m, null);
  return [n ? cuentaGente(personas.length - n, n, idioma) : "",
    cosas ? tx(`${cosas} ${cosas === 1 ? "thing" : "things"} within ${CERCA_VISTA_M} m`, `${cosas} ${cosas === 1 ? "cosa" : "cosas"} a menos de ${CERCA_VISTA_M} m`) : "",
    primera ? tx(`Nearest: ${respuesta(primera)}`, `Lo más cerca: ${respuesta(primera)}`) : "",
    resto > 0 ? tx(`${resto} more in this world`, `${resto} más en el mundo`) : ""].filter(Boolean).join(" · ");
}
