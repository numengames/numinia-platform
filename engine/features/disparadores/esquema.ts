// disparadores — the format of disparadores.json: the types of a trigger and its receivers, the reader that checks
// each line (leerReceptor, leerDisparador, leerDisparadores) and the writer that turns them back into file lines.
import { SENAL_APP_RE } from "../../packages/feature/src/index.ts";
import { ACCIONES, COOLDOWN_MAX_S, ESPERA_PASO_MAX_S, DISPARADORES_MAX, RECEPTORES_MAX, TIPOS } from "./feature.ts";
import type { Accion, Tipo } from "./feature.ts";
import { IDIOMA_DISPARADORES, textoDisparadores } from "./textos.ts";
import { cortar } from "../valores.ts";

export type Receptor = ReceptorBase & { /** whole seconds to wait BEFORE this action, counted from the step before (the first step never waits); absent = none */ espera?: number };
type ReceptorBase =
  | { accion: "muestra" | "oculta"; objeto: string }
  | { accion: "teletransporta"; x: number; y: number; z: number }
  | { accion: "da_paso"; mision: string; paso: number }
  | { accion: "abre_enlace"; enlace: string }
  | { accion: "suena"; sonido: string }
  | { accion: "vuelve_a_seguro" }
  /** EFX4: an explosion at a thing (`objeto`: its id or exact name, `x y z` are then ignored) or at a point; `sitio` and `tamano` as `view.efectos.explosion` */
  | { accion: "explota"; objeto: string; x: number; y: number; z: number; sitio: "suelo" | "aire"; tamano: number }
  /** PZ3: gives this look (an id the world lists; «propio» = their own avatar again) to whoever caused it; features/aspecto checks it against the world's list */
  | { accion: "da_aspecto"; aspecto: string }
  | { accion: "mueve"; objeto: string; /** optional: take the mover to this side (and do nothing if it is there); absent = alternate as before */ lado?: "a" | "b" };
export type Disparador = { id: string; nombre: string; tipo: Tipo; x: number; y: number; z: number; radio: number; alcance: number; frase: string; senal: string; cooldown: number; unSoloUso: boolean; bloqueada?: boolean; activa?: boolean; /** only a button: used but not drawn */ invisible?: boolean; receptores: Receptor[]; /** only a zone: what runs when the LAST person walks out (`al_salir` in the file); [] = nothing */ alSalir: Receptor[] };
export const ID_RE = /^[a-z0-9][a-z0-9-]{0,15}$/;
export const MISION_RE = /^[a-z0-9][a-z0-9_-]{0,31}$/;
const SENAL_RE = /^[a-z0-9][a-z0-9_-]{0,31}$/;

const entre = (v: unknown, min: number, max: number, def: number) => { const n = Number(v); return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : def; };

/** One receiver's line, checked (or why it is left out). Only the six actions of the ficha; anything else is a new piece. */
export function leerReceptor(r: unknown, idioma: string = IDIOMA_DISPARADORES, en?: (campo: string) => void): Receptor | string {
  const leido = leerReceptorBase(r, idioma, en);
  if (typeof leido === "string") return leido;
  // `espera` is an optional field at the END of a receiver: absent, null and 0 all mean «no wait» and are not kept
  const e = (r as Record<string, unknown> | null)?.espera;
  if (e === undefined || e === null) return leido;
  if (typeof e !== "number" || !Number.isInteger(e) || e < 0 || e > ESPERA_PASO_MAX_S) return en?.("espera"), textoDisparadores(idioma, "espera_mala", { max: ESPERA_PASO_MAX_S });
  return e > 0 ? { ...leido, espera: e } : leido;
}

/** The first action of a chain has nothing before it to wait for: a wait written there is dropped. */
export const sinEsperaInicial = (rs: Receptor[]): Receptor[] => rs.map((r, i) => { if (i || r.espera === undefined) return r; const { espera: _, ...resto } = r; return resto as Receptor; });

function leerReceptorBase(r: unknown, idioma: string, en?: (campo: string) => void): ReceptorBase | string {
  const mal = (campo: string, motivo: string): string => (en?.(campo), motivo);
  const tx = (clave: string, vars?: Record<string, string | number>) => textoDisparadores(idioma, clave, vars);
  const o = (r ?? {}) as Record<string, unknown>;
  const dicha = String(o.accion ?? "");
  if (!(ACCIONES as readonly string[]).includes(dicha)) return mal("accion", tx("accion_mala", { accion: dicha.slice(0, 24), lista: ACCIONES.join(", ") }));
  const accion = dicha as Accion;
  switch (accion) {
    case "muestra": case "oculta": {
      const objeto = cortar(String(o.objeto ?? ""), 60);
      return objeto ? { accion, objeto } : mal("objeto", tx("falta_objeto", { accion }));
    }
    case "mueve": {
      const objeto = cortar(String(o.objeto ?? ""), 60);
      if (!objeto) return mal("objeto", tx("falta_movedor"));
      // `lado` is optional: absent, null or "" = alternate (what «mueve» always did); "a" | "b" = go to that side
      if (o.lado === undefined || o.lado === null || o.lado === "") return { accion: "mueve", objeto };
      if (o.lado !== "a" && o.lado !== "b") return mal("lado", tx("lado_malo", { lado: cortar(String(o.lado), 12) }));
      return { accion: "mueve", objeto, lado: o.lado };
    }
    case "teletransporta":
      if (!Number.isFinite(Number(o.x)) || !Number.isFinite(Number(o.z))) return mal(Number.isFinite(Number(o.x)) ? "z" : "x", tx("tele_xyz"));
      return { accion, x: entre(o.x, -2000, 2000, 0), y: entre(o.y, -100, 500, 0), z: entre(o.z, -2000, 2000, 0) };
    case "da_paso":
      if (!MISION_RE.test(String(o.mision ?? ""))) return mal("mision", tx("paso_mision"));
      return { accion, mision: String(o.mision), paso: Math.round(entre(o.paso, 0, 999, 0)) };
    case "abre_enlace": {
      const enlace = String(o.enlace ?? "");
      if (!/^https:\/\/[^\s]{1,190}$/.test(enlace)) return mal("enlace", tx("enlace_https"));
      return { accion, enlace };
    }
    case "suena": {
      const sonido = String(o.sonido ?? "");
      if (!/^[a-z0-9_-]{1,32}$/.test(sonido)) return mal("sonido", tx("sonido_nombre"));
      return { accion, sonido };
    }
    case "explota": {
      const objeto = cortar(String(o.objeto ?? ""), 60);
      if (!objeto && (!Number.isFinite(Number(o.x)) || !Number.isFinite(Number(o.z)))) return mal("objeto", tx("explota_donde"));
      const sitio = o.sitio === undefined || o.sitio === null || o.sitio === "" ? "suelo" : o.sitio;
      if (sitio !== "suelo" && sitio !== "aire") return mal("sitio", tx("explota_sitio", { sitio: cortar(String(o.sitio), 12) }));
      if (o.tamano !== undefined && o.tamano !== null && o.tamano !== "" && !Number.isFinite(Number(o.tamano))) return mal("tamano", tx("explota_tamano"));
      return { accion, objeto, x: entre(o.x, -2000, 2000, 0), y: entre(o.y, -100, 500, 0), z: entre(o.z, -2000, 2000, 0), sitio, tamano: Math.round(entre(o.tamano, 0.5, 3, 1) * 10) / 10 };
    }
    case "da_aspecto": {
      const aspecto = String(o.aspecto ?? "");
      return /^[a-z0-9][a-z0-9-]{0,31}$/.test(aspecto) ? { accion, aspecto } : mal("aspecto", tx("aspecto_id"));
    }
    case "vuelve_a_seguro":
      return { accion };
  }
}

/** A trigger's line as read from the world's file, checked (or why it is left out). A bad receiver drops the whole
 * trigger: half a cable is worse than none, and the log says which line. */
export function leerDisparador(d: unknown, idioma: string = IDIOMA_DISPARADORES, en?: (ruta: string) => void): Disparador | string {
  const mal = (ruta: string, motivo: string): string => (en?.(ruta), motivo);
  const tx = (clave: string, vars?: Record<string, string | number>) => textoDisparadores(idioma, clave, vars);
  const o = (d ?? {}) as Record<string, unknown>;
  if (!ID_RE.test(String(o.id))) return mal("id", tx("id_malo", { id: String(o.id).slice(0, 16) }));
  const tipo = String(o.tipo ?? "");
  if (!(TIPOS as readonly string[]).includes(tipo)) return mal("tipo", tx("tipo_malo", { id: String(o.id), tipos: TIPOS.map((t) => `«${t}»`).join(", ") }));
  for (const campo of ["bloqueada", "activa", "invisible"] as const) {
    if (o[campo] !== undefined && typeof o[campo] !== "boolean") return mal(campo, `${o.id}.${campo}: ${idioma === "es" ? "usa true o false" : "use true or false"}`);
  }
  let senal = "";
  if (tipo === "senal") {
    senal = String(o.senal ?? "");
    if (!SENAL_RE.test(senal) && !SENAL_APP_RE.test(senal)) return mal("senal", tx("senal_mala", { id: String(o.id) }));
  } else {
    if (!Number.isFinite(Number(o.x)) || !Number.isFinite(Number(o.z))) return mal(Number.isFinite(Number(o.x)) ? "z" : "x", tx("xyz", { id: String(o.id) }));
  }
  if (!Array.isArray(o.receptores) || o.receptores.length === 0) return mal("receptores", tx("sin_receptores", { id: String(o.id) }));
  if (o.receptores.length > RECEPTORES_MAX) return mal("receptores", tx("mas_receptores", { id: String(o.id), max: RECEPTORES_MAX }));
  const receptores: Receptor[] = [];
  for (const [i, r] of o.receptores.entries()) {
    let en_campo = "";
    const leido = leerReceptor(r, idioma, (c) => { en_campo = c; });
    if (typeof leido === "string") return mal(`receptores[${i}].${en_campo}`, tx("receptor_n", { id: String(o.id), n: i + 1, motivo: leido }));
    receptores.push(leido);
  }
  receptores.splice(0, receptores.length, ...sinEsperaInicial(receptores));
  // `al_salir` (zona only): the receivers that run when the zone's last person leaves; same lines as `receptores`
  let alSalir: Receptor[] = [];
  if (o.al_salir !== undefined && o.al_salir !== null) {
    if (tipo !== "zona") return mal("al_salir", tx("salir_solo_zona", { id: String(o.id) }));
    if (!Array.isArray(o.al_salir)) return mal("al_salir", tx("salir_lista", { id: String(o.id) }));
    if (o.al_salir.length > RECEPTORES_MAX) return mal("al_salir", tx("mas_receptores", { id: String(o.id), max: RECEPTORES_MAX }));
    for (const [i, r] of o.al_salir.entries()) {
      let en_campo = "";
      const leido = leerReceptor(r, idioma, (c) => { en_campo = c; });
      if (typeof leido === "string") return mal(`al_salir[${i}].${en_campo}`, tx("receptor_salir_n", { id: String(o.id), n: i + 1, motivo: leido }));
      alSalir.push(leido);
    }
  }
  const nombre = cortar(String(o.nombre || tx(tipo === "zona" ? "nombre_zona" : tipo === "boton" ? "nombre_boton" : "nombre_senal")), 60) || tx("nombre_defecto");
  return {
    id: String(o.id), nombre, tipo: tipo as Tipo, x: entre(o.x, -2000, 2000, 0), z: entre(o.z, -2000, 2000, 0), y: entre(o.y, -100, 500, 0),
    radio: tipo === "zona" ? entre(o.radio, 0.5, 64, 3) : 0.5,
    alcance: tipo === "boton" ? entre(o.radio, 1, 16, 2) : 0,
    frase: tipo === "boton" ? cortar(String(o.frase || tx("frase_pulsar", { nombre })), 60) || tx("frase_pulsar", { nombre }) : "",
    senal,
    cooldown: Math.round(entre(o.cooldown, 0, COOLDOWN_MAX_S, 0)),
    unSoloUso: o.un_solo_uso === true,
    bloqueada: o.bloqueada === true, activa: o.activa !== false,
    ...(tipo === "boton" && o.invisible === true ? { invisible: true } : {}),
    receptores,
    alSalir: sinEsperaInicial(alSalir),
  };
}

/** The whole file (numinia-engine/disparadores@1: `{ "disparadores": [...] }`): what stays and why each line left. */
export function leerDisparadores(crudo: unknown, idioma: string = IDIOMA_DISPARADORES): { disparadores: Disparador[]; problemas: string[] } {
  const tx = (clave: string, vars?: Record<string, string | number>) => textoDisparadores(idioma, clave, vars);
  const problemas: string[] = [], out: Disparador[] = [];
  const lista = (crudo as { disparadores?: unknown } | null | undefined)?.disparadores;
  if (!Array.isArray(lista)) return { disparadores: [], problemas: [tx("sin_lista", { crudo: JSON.stringify(crudo).slice(0, 160) })] };
  const vistos = new Set<string>();
  for (const l of lista) {
    const d = leerDisparador(l, idioma);
    if (typeof d === "string") { problemas.push(tx("no_se_pone", { motivo: d })); continue; }
    if (vistos.has(d.id)) { problemas.push(tx("id_repetido", { id: d.id })); continue; }
    if (out.length >= DISPARADORES_MAX) { problemas.push(tx("mas_disparadores", { id: d.id, max: DISPARADORES_MAX })); continue; }
    vistos.add(d.id); out.push(d);
  }
  return { disparadores: out, problemas };
}

/** D-041 historias 5-6: la forma inversa de leerDisparador — del `Disparador` en memoria a la línea del fichero
 * (disparadores.json: `radio` es overloaded: el radio de la zona o el alcance del botón, según el tipo). Lo usa el
 * escritor en vivo (`crearDisparadores({ escribir })`) para reescribir el fichero entero tras un editar_receptores. */
export function serializarDisparador(d: Disparador): Record<string, unknown> {
  return {
    id: d.id, nombre: d.nombre, tipo: d.tipo, x: d.x, y: d.y, z: d.z,
    radio: d.tipo === "zona" ? d.radio : d.alcance,
    ...(d.tipo === "boton" ? { frase: d.frase } : {}),
    cooldown: d.cooldown, un_solo_uso: d.unSoloUso,
    receptores: d.receptores,
    ...(d.alSalir.length ? { al_salir: d.alSalir } : {}),
    ...(d.tipo === "senal" ? { senal: d.senal } : {}),
    ...(d.bloqueada ? { bloqueada: true } : {}),
    ...(d.activa === false ? { activa: false } : {}),
    ...(d.invisible ? { invisible: true } : {}),
  };
}
export const serializarDisparadores = (ds: Disparador[]) => ({ disparadores: ds.map(serializarDisparador) });
