// roles-ordenes: the chat orders about a world's roles — what each one checks, changes and answers — and the limits they
// apply. roles-mundo.ts keeps the state and hears the chat; here nothing is registered with the server.
import type { ServerApi } from "../../feature/src/index.ts";
import { MARCA_IA } from "../../instance/src/identidad.ts";
import { ACCION_PERMISO, ACCION_TEXTO, esBase, noPuedeDar, plano, rolPorNombre, tiene } from "./roles.ts";
import type { Acceso, Accion, Miembro, Rol } from "./roles.ts";
import { textoPrivadoFijo } from "./privado.ts";
import { comprobadorAdmin } from "./secret.ts";
import type { Freno } from "./freno.ts";
import type { crearConfirmaciones } from "./ia-confirma.ts";
import { crearHerencia } from "./origen.ts";
import type { crearPases } from "./roles-pases.ts";
import { marcaDe } from "./roles-datos-persona.ts";
import type { montarDatosPersona } from "./roles-datos-persona.ts";
import type { Denuncia, GestionAgentes, OpcionesRoles, Veto } from "./roles-mundo.ts";

export const ECHADO_MIN = 10;          // someone taken out may come back after this (STD-052 «may come back»)
export const SILENCIO_MIN = 10;        // /silenciar without minutes
export const SILENCIO_MAX_MIN = 1440;  // one day
const MOTIVO_MAX = 200;
export const NOMBRE_PROPIO_MAX = 48;   // bytes; mirrors chat's NOMBRE_MAX (packages never import features/: this package cannot share it)
export const DENUNCIAS_MAX = 100;      // reports a world keeps (the oldest goes first)
export const DENUNCIA_PAUSA_MS = 60_000; // one report a minute per person: a flood never reaches the moderators
export const DENUNCIAS_VER = 5;        // reports /denuncias reads out

const bytes = new TextEncoder();
/** At most `max` bytes of UTF-8, with «…» when something was left out. */
export function cortar(s: string, max: number): string {
  if (bytes.encode(s).length <= max) return s;
  let out = "";
  for (const ch of s) { if (bytes.encode(out + ch).length > max - 3) break; out += ch; } // «…» is 3 bytes in UTF-8
  return out + "…";
}
/** A name shown to everybody (H3c /nombre): no control characters, one line, cut to NOMBRE_PROPIO_MAX bytes. Unlike
 * pase.ts's own `limpiar`, this one never strips a trailing MARCA_IA: the order rejects it instead (see `ordenes.nombre`). */
function limpiarNombre(texto: string, max: number): string {
  const s = texto.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, " ").replace(/\s+/g, " ").trim();
  return cortar(s, max).trim();
}

/** The settings the orders change; roles-mundo.ts holds them, so every read and write goes to its own. */
export type AjustesRoles = {
  roles: Rol[];
  soloMiembros: boolean;
  voz: boolean;
  iaAjeno: boolean;
  iaSinConfirmar: boolean;
  config: Record<string, unknown>;                      // as stored
};

export type Orden = (from: number, resto: string) => void;

type DatosPersona = ReturnType<typeof montarDatosPersona>;

/** What the roles of the world share with the orders: the same maps and sets, not copies. */
export type ContextoOrdenes = {
  a: ServerApi;
  o: Pick<OpcionesRoles, "privado" | "puerta" | "origen">;
  s: AjustesRoles;
  ahora: () => number;
  log: (line: string) => void;
  huella: string | null;                                // of the administration code the owners used
  emisor: string;
  enSuIdioma: (texto: string) => string;
  esAdmin: ReturnType<typeof comprobadorAdmin>;
  freno: Freno;
  confirmaciones: ReturnType<typeof crearConfirmaciones>;
  herencia: ReturnType<typeof crearHerencia>;
  duenos: Set<string>;
  miembros: Map<string, string[]>;
  vetos: Map<string, Veto>;
  echados: Map<string, { nombre: string; hasta: number }>;
  silencios: Map<string, number>;
  bloqueos: Map<string, Set<string>>;
  nombres: Map<string, string>;
  apariciones: Map<string, { x: number; y: number; z: number }>;
  ultimaDenuncia: Map<string, number>;
  escenario: Set<string>;
  denuncias: Denuncia[];                                // changed in place
  pases: ReturnType<typeof crearPases>["pases"];
  bloqueosMax: number;
  gestion: GestionAgentes;
  esIA: (id: string) => boolean;
  accesoDe: (id: string | undefined) => Acceso;
  miembroDe: (id: string | undefined) => Miembro | null;
  todosConstruyen: () => boolean;
  calladoHasta: (id: string) => number;
  persona: (from: number, resto: string, aMiTambien?: boolean) => { e: number; id: string; nombre: string; resto: string } | null;
  sobre: (from: number, accion: Accion, p: { id: string }) => Acceso | null;
  avisar: (e: number, texto: string) => void;
  cambio: (e: number) => void;
  nombre: (e: number) => string;
  conectadoComo: (id: string) => number[];
  origenDe: (e: number) => string | null;
  sacar: (e: number, motivo: string) => void;
  guardarSilencios: () => void;
  entregar: DatosPersona["entregar"];
  pideDatos: DatosPersona["pideDatos"];
  otraPersona: DatosPersona["otraPersona"];
  pedirBorrado: DatosPersona["pedirBorrado"];
};

/** The orders by the word typed after «/». */
export function crearOrdenes(c: ContextoOrdenes): Record<string, Orden> {
  const { confirmaciones, a, o, s, ahora, log, huella, emisor, enSuIdioma, esAdmin, freno, herencia, duenos, miembros, vetos, echados, silencios, bloqueos, nombres, apariciones, ultimaDenuncia, escenario, denuncias, pases, bloqueosMax, gestion, esIA, accesoDe, miembroDe, todosConstruyen, calladoHasta, persona, sobre, avisar, cambio, nombre, conectadoComo, origenDe, sacar, guardarSilencios, entregar, pideDatos, otraPersona, pedirBorrado } = c;
  const TEXTO_PRIVADO_FIJO = textoPrivadoFijo(emisor);

  const guardarMiembro = (id: string) => { const r = miembros.get(id) ?? []; if (r.length) a.store.set(`m:${id}`, r); else { miembros.delete(id); a.store.delete(`m:${id}`); } };
  /** F1: tell the chat who stops/starts reading whom, for every connected device of both. */
  const avisarBloqueo = (oyente: string, hablante: string, si: boolean) => { for (const q of conectadoComo(oyente)) for (const h of conectadoComo(hablante)) a.emit("bloqueo", { quien: q, a: h, si: si ? 1 : 0 }, "server"); };
  const silenciar = (from: number, p: { id: string; nombre: string }, min: number) => {
    if (min === 0) { silencios.delete(p.id); silencios.delete(marcaDe(p.id)); herencia.levantar("silencio", p.id); herencia.perdonar(p.id, "silencio"); }
    else { silencios.set(p.id, ahora() + min * 60000); for (const e of conectadoComo(p.id)) herencia.sancionar(origenDe(e), "silencio", p.id, ahora() + min * 60000, ahora()); }
    guardarSilencios();
    for (const e of conectadoComo(p.id)) { a.emit("silencio", { quien: e, segundos: min * 60 }, "server"); avisar(e, min ? `${nombre(from)} te ha silenciado ${min} min: nadie te lee en el chat ni te oye por voz.` : `${nombre(from)} te ha devuelto la palabra: ya te leen y te oyen.`); }
    log(`[roles] ${a.who(from)?.id} silencia a ${p.id} ${min} min`);
    avisar(from, min ? `${p.nombre} queda en silencio ${min} min (chat y voz).` : `${p.nombre} puede volver a hablar.`);
  };

  /** ux2-gente: who reads the reports: anyone who may silence, take out or ban (owners included). */
  const modera = (x: Acceso): boolean => tiene(x, "silenciar") || tiene(x, "echar") || tiene(x, "vetar");
  const CON_SI = /(^|\s+)s[ií]$/i;
  const guardarConfig = () => { s.config = { ...s.config, soloMiembros: s.soloMiembros, voz: s.voz, ...(s.iaAjeno || "iaAjeno" in s.config ? { iaAjeno: s.iaAjeno } : {}), ...(s.iaSinConfirmar || "iaSinConfirmar" in s.config ? { iaSinConfirmar: s.iaSinConfirmar } : {}) }; a.store.set("config", s.config); };
  /** The world's settings (manage-organization): may `from` change them? Says why not. */
  const ajusta = (from: number): boolean => {
    if (tiene(accesoDe(a.who(from)?.id), "ajustar")) return true;
    avisar(from, `No tienes permiso para ${ACCION_TEXTO.ajustar}.`); return false;
  };

  const ordenes: Record<string, Orden> = {
    confirmar: (from, resto) => confirmaciones.contestar(from, resto, true),
    denegar: (from, resto) => confirmaciones.contestar(from, resto, false),
    "ia-sin-confirmar": (from, resto) => {
      if (!accesoDe(a.who(from)?.id).dueno) { avisar(from, "Solo el dueño del mundo decide si las IA pueden hacer sin permiso de una persona lo que no se deshace."); return; }
      const v = plano(resto);
      if (v !== "si" && v !== "no") { avisar(from, `Ahora ${s.iaSinConfirmar ? "las IA hacen lo que no se puede deshacer sin preguntar a nadie" : "lo que una IA pide y no se puede deshacer espera el sí de una persona"}. Escribe /ia-sin-confirmar sí o /ia-sin-confirmar no.`); return; }
      s.iaSinConfirmar = v === "si"; guardarConfig();
      log(`[roles] ${a.who(from)?.id}: las IA sin confirmar = ${s.iaSinConfirmar}`);
      avisar(from, s.iaSinConfirmar ? "Desde ahora las IA hacen lo que no se puede deshacer sin esperar el sí de una persona." : "Desde ahora lo que una IA pide y no se puede deshacer espera el sí de una persona.");
    },
    roles: (from) => {
      const w = a.who(from), yo = accesoDe(w?.id), m = miembroDe(w?.id), pase = w && !duenos.has(w.id) ? pases.get(w.id)?.pase : undefined;
      const mios = yo.dueno ? enSuIdioma("dueño del mundo") : pase ? [...pase.roles.map((r) => r.nombre), "@todos"].join(", ") + enSuIdioma(` (de ${emisor})`) : [...s.roles.filter((r) => m?.roles.includes(r.id)).map((r) => r.nombre), "@todos"].join(", ");
      const puedo = (Object.keys(ACCION_PERMISO) as Accion[]).filter((x) => tiene(yo, x)).map((x) => ACCION_TEXTO[x]);
      avisar(from, `Eres: ${mios}. Puedes: ${puedo.length ? puedo.join(", ") : "mirar y hablar"}. Roles de este mundo: ${s.roles.map((r) => r.nombre).join(", ")}${s.soloMiembros ? " (solo para miembros)" : ""}.`);
      avisar(from, "Órdenes: /dar y /quitar <persona> <rol> · /silenciar <persona> [minutos] · /hablar <persona> · /echar <persona> · /vetar <persona> <motivo> · /perdonar <nombre> · /denunciar <persona> <motivo> · /denuncias · /solo-miembros sí|no · /construir todos|nadie · /ia-ajeno sí|no · /ia-sin-confirmar sí|no · /confirmar y /denegar <número> · /voz sí|no · /escenario · /agente · /dueño <código> · /nombre <nombre> · /aparecer aquí|quitar · /chat borrar · /mis-datos · /borrar-mis-datos · /datos-de y /borrar-datos-de <persona o id>");
    },
    // M17: the stage. Whoever is on it is heard by everyone in the world, unpanned (the instance asks `enEscenario` per
    // frame). Only moderation (manage-rituals) puts people on and takes them off; you may put yourself. Not stored.
    escenario: (from, resto) => {
      const [verbo = ""] = resto.split(/\s+/), v = plano(verbo);
      if (v === "") {
        const quienes = [...escenario].map((id) => conectadoComo(id).map(nombre)[0] ?? `(fuera: ${id})`);
        avisar(from, quienes.length ? `En el escenario: ${quienes.join(", ")}. Su voz la oye todo el mundo.` : "No hay nadie en el escenario: cada voz llega solo a quien está cerca.");
        if (tiene(accesoDe(a.who(from)?.id), "escenario")) avisar(from, "Órdenes: /escenario <persona> (sube; puedes subirte tú) · /escenario quitar <persona> · /escenario nadie.");
        return;
      }
      if (!tiene(accesoDe(a.who(from)?.id), "escenario")) { avisar(from, `No tienes permiso para ${ACCION_TEXTO.escenario}.`); return; }
      const todos = (texto: string) => { for (const e of a.players()) avisar(e, texto); }; // the whole zone hears who takes the stage (same fan-out as the chat)
      if (v === "nadie") {
        if (!escenario.size) { avisar(from, "El escenario ya está vacío."); return; }
        escenario.clear();
        log(`[roles] ${a.who(from)?.id} vacía el escenario`);
        todos(`${nombre(from)} vacía el escenario: cada voz vuelve a llegar solo a quien está cerca.`);
        return;
      }
      if (v === "quitar") {
        const p = persona(from, resto.slice(verbo.length).trim(), true); if (!p) return;
        if (!escenario.delete(p.id)) { avisar(from, `${p.nombre} no está en el escenario.`); return; }
        log(`[roles] ${a.who(from)?.id} baja del escenario a ${p.id}`);
        todos(`${p.nombre} baja del escenario.`);
        return;
      }
      const p = persona(from, resto, true); if (!p) return;
      if (esIA(p.id)) { avisar(from, "Una IA no sube al escenario."); return; }
      if (escenario.has(p.id)) { avisar(from, `${p.nombre} ya está en el escenario.`); return; }
      escenario.add(p.id);
      log(`[roles] ${a.who(from)?.id} sube al escenario a ${p.id}`);
      todos(`${p.nombre} sube al escenario: su voz la oye todo el mundo.`);
    },
    "dueño": (from, resto) => {
      const w = a.who(from);
      if (!w || esIA(w.id)) { avisar(from, "Primero hace falta que el mundo sepa quién eres (recarga la página)."); return; }
      if (!esAdmin) { avisar(from, "Este servidor no tiene código de administración: nadie puede hacerse dueño así."); return; }
      const origen = o.origen?.(from) ?? null, falta = freno.espera(origen, ahora());
      if (falta > 0) { avisar(from, `Demasiados intentos: espera ${Math.ceil(falta / 60000)} min.`); return; }
      if (!esAdmin(resto.trim())) {
        freno.fallo(origen, ahora());
        log(`[roles] código de administración equivocado (${w.id})`);
        avisar(from, "Ese no es el código de administración."); return;
      }
      duenos.add(w.id); a.store.set("duenos", [...duenos].map((id) => ({ id, codigo: huella })));
      log(`[roles] ${w.id} («${w.nombre}») es dueño del mundo`);
      cambio(from);
      avisar(from, "Ya eres dueño de este mundo: puedes todo, también dar roles. Escribe /roles para verlo.");
    },
    dar: (from, resto) => darQuitar(from, resto, true),
    quitar: (from, resto) => darQuitar(from, resto, false),
    silenciar: (from, resto) => {
      const p = persona(from, resto); if (!p || !sobre(from, "silenciar", p)) return;
      const min = p.resto === "" ? SILENCIO_MIN : Number(p.resto);
      if (!(Number.isInteger(min) && min >= 0 && min <= SILENCIO_MAX_MIN)) { avisar(from, `Minutos: un número de 0 a ${SILENCIO_MAX_MIN} (0 = que vuelva a hablar).`); return; }
      silenciar(from, p, min);
    },
    hablar: (from, resto) => {
      const p = persona(from, resto); if (!p || !sobre(from, "silenciar", p)) return;
      if (!silencios.has(p.id) && !calladoHasta(p.id)) { avisar(from, `${p.nombre} no estaba en silencio.`); return; }
      silenciar(from, p, 0);
    },
    // F1: a personal block — no permission needed; it only changes what YOU read and hear
    bloquear: (from, resto) => {
      const w = a.who(from); if (!w) { avisar(from, "Primero hace falta que el mundo sepa quién eres (recarga la página)."); return; }
      const p = persona(from, resto); if (!p) return;
      const mios = bloqueos.get(w.id) ?? new Set<string>();
      if (mios.has(p.id)) { avisar(from, `Ya no lees ni oyes a ${p.nombre}. /desbloquear ${p.nombre} para volver a hacerlo.`); return; }
      if (mios.size >= bloqueosMax) { avisar(from, `Ya has bloqueado a ${bloqueosMax} personas: desbloquea a alguien primero.`); return; }
      mios.add(p.id); bloqueos.set(w.id, mios); a.store.set(`b:${w.id}`, [...mios]);
      avisarBloqueo(w.id, p.id, true);
      avisar(from, `Desde ahora no lees ni oyes a ${p.nombre}; los demás sí. /desbloquear ${p.nombre} lo deshace.`);
    },
    desbloquear: (from, resto) => {
      const w = a.who(from); if (!w) { avisar(from, "Primero hace falta que el mundo sepa quién eres (recarga la página)."); return; }
      const p = persona(from, resto); if (!p) return;
      const mios = bloqueos.get(w.id);
      if (!mios || ![p.id, marcaDe(p.id)].filter((x) => mios.delete(x)).length) { avisar(from, `No tenías bloqueado a ${p.nombre}.`); return; }
      if (mios.size) a.store.set(`b:${w.id}`, [...mios]); else { bloqueos.delete(w.id); a.store.delete(`b:${w.id}`); }
      avisarBloqueo(w.id, p.id, false);
      avisar(from, `Vuelves a leer y oír a ${p.nombre}.`);
    },
    // ux2-gente: a report about someone, for whoever moderates (mute-, remove- or ban-members): those connected now hear
    // it at once, and it stays in the store so a moderator who comes later reads it with /denuncias. Never published.
    denunciar: (from, resto) => {
      const w = a.who(from); if (!w) { avisar(from, "Primero hace falta que el mundo sepa quién eres (recarga la página)."); return; }
      const p = persona(from, resto); if (!p) return;
      const motivo = cortar(p.resto, MOTIVO_MAX);
      if (!motivo) { avisar(from, `Di qué ha pasado: /denunciar ${p.nombre} <motivo>.`); return; }
      const antes = ultimaDenuncia.get(w.id);
      if (antes !== undefined && ahora() - antes < DENUNCIA_PAUSA_MS) { avisar(from, `Espera ${Math.ceil((DENUNCIA_PAUSA_MS - (ahora() - antes)) / 1000)} s para enviar otro aviso.`); return; }
      ultimaDenuncia.set(w.id, ahora());
      const d: Denuncia = { de: w.id, deNombre: w.nombre, a: p.id, aNombre: p.nombre, motivo, cuando: new Date(ahora()).toISOString() };
      denuncias.push(d); while (denuncias.length > DENUNCIAS_MAX) denuncias.shift();
      a.store.set("denuncias", denuncias);
      const mods = a.players().filter((e) => e !== from && e !== p.e && modera(accesoDe(a.who(e)?.id)));
      for (const e of mods) avisar(e, `Aviso para moderación: ${w.nombre} denuncia a ${p.nombre}: «${motivo}». /denuncias para ver los últimos.`);
      log(`[roles] ${w.id} denuncia a ${p.id}: ${motivo}`);
      avisar(from, mods.length ? `Aviso enviado a moderación (${mods.length} ${mods.length === 1 ? "persona conectada" : "personas conectadas"}). Queda guardado para quien modere este mundo.` : "Aviso guardado: ahora no hay nadie de moderación conectado; lo leerán al entrar con /denuncias.");
    },
    denuncias: (from) => {
      if (!modera(accesoDe(a.who(from)?.id))) { avisar(from, "Solo quien modera este mundo lee los avisos."); return; }
      if (!denuncias.length) { avisar(from, "No hay ningún aviso de moderación."); return; }
      for (const d of denuncias.slice(-DENUNCIAS_VER).reverse()) avisar(from, `${d.cuando.slice(0, 16).replace("T", " ")} UTC · ${d.deNombre} denuncia a ${d.aNombre}: «${d.motivo}»`);
    },
    echar: (from, resto) => {
      const p = persona(from, resto); if (!p || !sobre(from, "echar", p)) return;
      echados.set(p.id, { nombre: p.nombre, hasta: ahora() + ECHADO_MIN * 60000 });
      a.emit("echado", { persona: p.id }, "server");
      for (const e of conectadoComo(p.id)) herencia.sancionar(origenDe(e), "fuera", p.id, ahora() + ECHADO_MIN * 60000, ahora());
      for (const e of conectadoComo(p.id)) sacar(e, `${nombre(from)} te ha sacado de este mundo. Puedes volver dentro de ${ECHADO_MIN} min.`);
      log(`[roles] ${a.who(from)?.id} echa a ${p.id}`);
      avisar(from, `${p.nombre} sale del mundo durante ${ECHADO_MIN} min.`);
    },
    vetar: (from, resto) => {
      const p = persona(from, resto); if (!p || !sobre(from, "vetar", p)) return;
      const motivo = cortar(p.resto, MOTIVO_MAX);
      if (!motivo) { avisar(from, "Di por qué: /vetar <persona> <motivo>. Queda escrito."); return; }
      const v: Veto = { nombre: p.nombre, motivo, por: a.who(from)?.id ?? "", cuando: new Date(ahora()).toISOString() };
      vetos.set(p.id, v); a.store.set(`veto:${p.id}`, v);
      a.emit("echado", { persona: p.id }, "server");
      for (const e of conectadoComo(p.id)) herencia.sancionar(origenDe(e), "fuera", p.id, Infinity, ahora());
      for (const e of conectadoComo(p.id)) sacar(e, `Te han vetado en este mundo: ${motivo}`);
      log(`[roles] ${v.por} veta a ${p.id}: ${motivo}`);
      avisar(from, `${p.nombre} queda vetado. Para levantarlo: /perdonar ${p.nombre}`);
    },
    perdonar: (from, resto) => {
      if (!tiene(accesoDe(a.who(from)?.id), "vetar")) { avisar(from, "No tienes permiso para levantar vetos."); return; }
      const k = resto.toLowerCase().trim();
      const ids = [...new Set([...[...vetos].filter(([, v]) => v.nombre.toLowerCase() === k).map(([id]) => id), ...[...echados].filter(([, v]) => v.nombre.toLowerCase() === k).map(([id]) => id)])];
      if (!ids.length) { avisar(from, "No hay nadie vetado ni echado con ese nombre."); return; }
      for (const id of ids) { vetos.delete(id); echados.delete(id); a.store.delete(`veto:${id}`); herencia.levantar("fuera", id); }
      log(`[roles] ${a.who(from)?.id} perdona a ${ids.join(", ")}`);
      avisar(from, `${resto.trim()} puede volver a entrar.`);
    },
    "mis-datos": (from) => { const w = pideDatos(from); if (w) entregar(from, w.id); },
    "borrar-mis-datos": (from, resto) => { const w = pideDatos(from); if (w) pedirBorrado(from, w, w.id, CON_SI.test(resto), "/borrar-mis-datos"); },
    "datos-de": (from, resto) => { if (!pideDatos(from)) return; const id = otraPersona(from, resto); if (id) entregar(from, id); },
    "borrar-datos-de": (from, resto) => {
      const w = pideDatos(from); if (!w) return;
      const quienTexto = resto.replace(CON_SI, ""), id = otraPersona(from, quienTexto);
      if (id) pedirBorrado(from, w, id, CON_SI.test(resto), `/borrar-datos-de ${cortar(quienTexto, 48)}`);
    },
    "solo-miembros": (from, resto) => {
      if (!ajusta(from)) return;
      const v = plano(resto);
      if (o.privado && v === "no") { avisar(from, TEXTO_PRIVADO_FIJO); return; }
      if (v !== "si" && v !== "no") { avisar(from, o.privado ? TEXTO_PRIVADO_FIJO : `Ahora ${s.soloMiembros ? "solo entran miembros" : "entra cualquiera"}. Escribe /solo-miembros sí o /solo-miembros no.`); return; }
      s.soloMiembros = v === "si"; guardarConfig();
      log(`[roles] ${a.who(from)?.id}: solo para miembros = ${s.soloMiembros}`);
      avisar(from, s.soloMiembros ? "Desde ahora solo entran miembros (quien tiene un rol con «enter-worlds»). Quien ya está dentro sigue." : "Desde ahora entra cualquiera.");
    },
    // who may build: «build-in-worlds» of the base role, kept with the roles (datos/roles: it travels in the zip)
    construir: (from, resto) => {
      if (!ajusta(from)) return;
      const v = plano(resto);
      if (v !== "todos" && v !== "nadie") { avisar(from, `Ahora ${todosConstruyen() ? "construye cualquiera (@todos)" : "construye solo quien tiene un rol con «build-in-worlds»"}. Escribe /construir todos o /construir nadie.`); return; }
      const si = v === "todos";
      s.roles = s.roles.map((r) => (esBase(r) ? { ...r, permisos: si ? [...new Set([...r.permisos, "build-in-worlds" as const])] : r.permisos.filter((p) => p !== "build-in-worlds") } : r));
      a.store.set("roles", s.roles);
      for (const e of a.players()) cambio(e); // every page and AI learns at once whether it builds
      log(`[roles] ${a.who(from)?.id}: @todos construye = ${si}`);
      avisar(from, si ? "Desde ahora construye cualquiera que entre (también las IA del mundo)." : "Desde ahora construye solo quien tiene un rol con «build-in-worlds» (y los dueños).");
    },
    "ia-ajeno": (from, resto) => {
      if (!accesoDe(a.who(from)?.id).dueno) { avisar(from, "Solo el dueño del mundo decide si las IA pueden cambiar lo que no han puesto."); return; }
      const v = plano(resto);
      if (v !== "si" && v !== "no") { avisar(from, `Ahora ${s.iaAjeno ? "las IA que construyen pueden cambiar lo ajeno: objetos, elementos, cables, el entorno (cielo y luz) y la aventura escrita por otras IA" : "cada IA cambia solo lo suyo (objetos, elementos, cables, aventura), no el entorno (cielo, luz); por encargo, también objetos de quien encarga"}. Escribe /ia-ajeno sí o /ia-ajeno no.`); return; }
      s.iaAjeno = v === "si"; guardarConfig();
      log(`[roles] ${a.who(from)?.id}: las IA cambian lo ajeno = ${s.iaAjeno}`);
      avisar(from, s.iaAjeno ? "Desde ahora las IA que construyen pueden cambiar lo que no han puesto: objetos, elementos, cables, el entorno (cielo y luz) y la aventura escrita por otras IA." : "Desde ahora cada IA cambia solo lo suyo (objetos, elementos, cables, aventura) y no el entorno (cielo y luz). Por encargo, también los objetos de quien encarga.");
    },
    // the microphones: relayed or not (the instance asks before every voice frame, so it acts at once)
    voz: (from, resto) => {
      if (!ajusta(from)) return;
      const v = plano(resto);
      if (v !== "si" && v !== "no") { avisar(from, `Ahora ${s.voz ? "la voz llega a quien está cerca" : "no se oye ningún micrófono"}. Escribe /voz sí o /voz no.`); return; }
      s.voz = v === "si"; guardarConfig();
      log(`[roles] ${a.who(from)?.id}: voz = ${s.voz}`);
      avisar(from, s.voz ? "Desde ahora la voz de cada micrófono llega a quien está cerca." : "Desde ahora no se oye ningún micrófono en este mundo.");
    },
    // ADR-080: the outside AIs this world lets in, by their public key (aventura/agentes/<id>.json; puerta.ts)
    agente: (from, resto) => {
      if (!ajusta(from)) return;
      const pu = o.puerta;
      if (!pu) { avisar(from, "Este servidor no tiene puerta para agentes de fuera."); return; }
      const [verbo = "", ...trozos] = resto.split(/\s+/).filter(Boolean);
      const v = plano(verbo);
      if (v === "" || v === "lista") {
        const ag = pu.agentes;
        avisar(from, ag.length ? `Agentes de fuera de este mundo: ${ag.map((x) => `${x.id} («${x.nombre}${MARCA_IA}», ${x.rol ? enSuIdioma(`rol ${x.rol}`) : "@todos"})`).join(", ")}.` : "Este mundo no deja entrar a ningún agente de fuera todavía.");
        avisar(from, "Órdenes: /agente añadir <id> <nombre…> <clave ed25519:…> [rol] · /agente quitar <id>. La clave la da node tools/agente.ts nuevo <id> donde vive el agente.");
        return;
      }
      if (v === "anadir") {
        const i = trozos.findIndex((t) => t.startsWith("ed25519:"));
        if (trozos.length < 3 || i < 2) { avisar(from, "Escribe /agente añadir <id> <nombre…> <clave ed25519:…> [rol]. La línea entera te la da node tools/agente.ts nuevo <id>."); return; }
        const r = gestion.anadir(a.who(from)?.nombre ?? "dueño del mundo", { id: trozos[0], nombre: trozos.slice(1, i).join(" "), clave: trozos[i], rol: trozos.slice(i + 1).join(" ") });
        avisar(from, r.texto);
        return;
      }
      if (v === "quitar") {
        avisar(from, gestion.quitar(trozos[0] ?? "").texto);
        return;
      }
      avisar(from, "Escribe /agente (lista), /agente añadir <id> <nombre…> <clave> [rol] o /agente quitar <id>.");
    },
    // H3c: se guarda con la identidad (I1): el mismo id vuelve a tener este nombre en otra sesión o tras un reinicio.
    // La cola « · IA» (MARCA_IA) la pone el servidor solo para agentes con billete (identidad.ts): nadie la escribe a mano.
    nombre: (from, resto) => {
      const w = a.who(from);
      if (!w) { avisar(from, "Primero hace falta que el mundo sepa quién eres (recarga la página)."); return; }
      if (esIA(w.id)) { avisar(from, "Una IA no se cambia el nombre por el chat: lo pone el servidor."); return; }
      const nuevo = limpiarNombre(resto, NOMBRE_PROPIO_MAX);
      if (!nuevo) { avisar(from, "Escribe /nombre <nombre>."); return; }
      if (nuevo.endsWith(MARCA_IA)) { avisar(from, `Ese nombre no vale: termina en «${MARCA_IA}», que el servidor reserva para los agentes de IA.`); return; }
      nombres.set(w.id, nuevo); a.store.set(`n:${w.id}`, nuevo);
      log(`[roles] ${w.id} se pone el nombre «${nuevo}»`);
      a.emit("nombreCambiado", { quien: from, nombre: nuevo }, "server");
      avisar(from, `Desde ahora te llamas «${nuevo}».`);
    },
    // H3c: punto de reaparición propio (D-045 ya devuelve al último suelo seguro o al de la casa; esto fija el tuyo).
    // Se guarda con la identidad; al volver a entrar (otra pestaña, otro día) apareces ahí (ver el onIdentify de roles-mundo.ts).
    aparecer: (from, resto) => {
      const w = a.who(from);
      if (!w) { avisar(from, "Primero hace falta que el mundo sepa quién eres (recarga la página)."); return; }
      if (esIA(w.id)) { avisar(from, "Una IA no tiene un punto de aparición propio."); return; }
      const v = plano(resto);
      if (v === "aqui") {
        const p = a.position(from);
        if (!p) { avisar(from, "No sé dónde estás: vuelve a intentarlo dentro del mundo."); return; }
        apariciones.set(w.id, p); a.store.set(`ap:${w.id}`, p);
        log(`[roles] ${w.id} fija su punto de aparición en (${p.x.toFixed(1)}, ${p.y.toFixed(1)}, ${p.z.toFixed(1)})`);
        avisar(from, "Hecho: desde ahora apareces aquí cuando entras en este mundo. /aparecer quitar lo deshace.");
        return;
      }
      if (v === "quitar") {
        if (!apariciones.delete(w.id)) { avisar(from, "No tenías un punto de aparición propio."); return; }
        a.store.delete(`ap:${w.id}`);
        log(`[roles] ${w.id} quita su punto de aparición`);
        avisar(from, "Hecho: vuelves a aparecer donde aparece cualquiera.");
        return;
      }
      avisar(from, "Escribe /aparecer aquí (para aparecer donde estás ahora) o /aparecer quitar (para dejarlo).");
    },
    // H3c: manage-organization, como /construir, /voz y /solo-miembros.
    chat: (from, resto) => {
      if (!ajusta(from)) return;
      const v = plano(resto);
      if (v !== "borrar") { avisar(from, "Escribe /chat borrar para vaciar el historial de la zona."); return; }
      a.emit("borrarHistorial", {}, "server");
      log(`[roles] ${a.who(from)?.id} borra el historial del chat de la zona`);
      avisar(from, "Hecho: el historial de la zona está vacío. Quien entre a partir de ahora no verá lo de antes.");
    },
  };
  ordenes.dueno = ordenes["dueño"];
  ordenes.agentes = ordenes.agente;

  const darQuitar = (from: number, resto: string, dar: boolean) => {
    const p = persona(from, resto); if (!p) return;
    if (esIA(p.id)) { avisar(from, "Una IA no tiene roles propios: hace lo de @todos y nunca más que quien responde de ella (STD-051)."); return; }
    if (pases.has(p.id) && !duenos.has(p.id)) { avisar(from, `Los roles de ${p.nombre} vienen de su pase de ${emisor}: se cambian allí, no aquí.`); return; }
    const rol = rolPorNombre(s.roles, p.resto);
    if (!rol) { avisar(from, `¿Qué rol? Los de este mundo: ${s.roles.map((r) => r.nombre).join(", ")}.`); return; }
    const no = noPuedeDar(accesoDe(a.who(from)?.id), accesoDe(p.id), rol);
    if (no) { avisar(from, no); return; }
    const tenia = miembros.get(p.id) ?? [];
    if (dar === tenia.includes(rol.id)) { avisar(from, `${p.nombre} ${dar ? "ya tiene" : "no tiene"} «${rol.nombre}».`); return; }
    miembros.set(p.id, dar ? [...tenia, rol.id] : tenia.filter((x) => x !== rol.id));
    guardarMiembro(p.id);
    log(`[roles] ${a.who(from)?.id} ${dar ? "da" : "quita"} «${rol.id}» a ${p.id}`);
    for (const e of conectadoComo(p.id)) { cambio(e); avisar(e, `${nombre(from)} te ha ${dar ? "dado" : "quitado"} el rol «${rol.nombre}». Escribe /roles para ver qué puedes hacer.`); }
    avisar(from, `${p.nombre} ${dar ? "tiene ahora" : "ya no tiene"} «${rol.nombre}».`);
  };

  return ordenes;
}
