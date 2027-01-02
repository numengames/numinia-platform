// The server's settings from environment variables: what main.ts reads once at start, and what stands in for the options a
// caller of startServer leaves out. Pure (it only reads the `env` it is given) and never puts a key in a log or an error.
import { join } from "node:path";
import { configPase } from "./pase.ts";
import { leerPrivado } from "./privado.ts";
import { leerOrigenesPanel } from "./panel-origenes.ts";
import { leerTopeIp } from "./tope-ip.ts";
import { leerVacioMin } from "./dormir.ts";
import { puertaDeEntorno } from "./condiciones.ts";
import { intervaloDeEntorno } from "./condiciones-fuente.ts";
import { idiomaDeNacimiento, plantillaDeArranque } from "./mundo-carpeta.ts";
import type { Carpeta } from "./mundo-carpeta.ts";
import type { ServerOptions } from "./server.ts";

export type Env = Record<string, string | undefined>;

/** What startServer uses for each setting: the option when it was given (even an empty one), else the variable.
 * `pase`, `panel` and `privado` carry their own error: the caller decides when a wrong one stops the start. */
export function ajustesDeServidor(o: ServerOptions, env: Env) {
  const pase = o.pase === undefined ? configPase(env) : { ok: true as const, pase: o.pase };
  const claveCerebro = env.CEREBRO_CLAVE ?? env.ANTHROPIC_API_KEY ?? "";
  return {
    secreto: o.secret ?? env.MOTOR_SECRET,
    admin: o.admin ?? env.MOTOR_ADMIN,
    pase,
    panel: leerOrigenesPanel(o.panelOrigenes ?? env.MOTOR_PANEL_ORIGENES),
    privado: leerPrivado(o.privado === undefined ? env.MOTOR_PRIVADO : o.privado ? "si" : "no", pase.ok && pase.pase !== null),
    habitantesSinRecarga: env.MOTOR_HABITANTES_SIN_RECARGA === "1",
    pensar: claveCerebro.length >= 20, // whether a provider key is configured; the key itself stays here
    modeloCerebro: env.CEREBRO_MODELO,
    dominios: o.dominios ?? (env.MOTOR_DOMINIO ?? "").split(",").filter((d) => d.trim()),
    voz: o.voz ?? env.MOTOR_VOZ !== "no",
    optimizar: o.optimizar ?? env.MOTOR_OPTIMIZAR !== "no",
    agentes: o.agentes ?? env.MOTOR_AGENTES_SECRET,
    metricasAbiertas: o.metricasAbiertas ?? env.MOTOR_METRICAS === "abiertas",
    inactivoMin: o.inactivoMin ?? env.MOTOR_INACTIVO_MIN,
  };
}

/** Everything the start-up reads that does not depend on the world folder, checked before the world is touched.
 * The first wrong value is the answer: `zona` is the log's tag, `error` says what to write. */
export function leerArranque(env: Env) {
  const mal = (zona: string, error: string) => ({ ok: false as const, zona, error });
  // H3b: numinia.com's world pass. A key that is set but wrong stops the start (fail closed).
  const pase = configPase(env);
  if (!pase.ok) return mal("pase", pase.error);
  // A private world (MOTOR_PRIVADO=si, privado.ts): only its community enters. Needs the passes.
  const privado = leerPrivado(env.MOTOR_PRIVADO, pase.pase !== null);
  if (!privado.ok) return mal("privado", privado.error);
  // The panel's browser origins (MOTOR_PANEL_ORIGENES, panel-origenes.ts).
  const panel = leerOrigenesPanel(env.MOTOR_PANEL_ORIGENES);
  if (!panel.ok) return mal("panel", panel.error);
  // O4a: the most connections one network address may hold (MOTOR_MAX_CONN_IP, 0 = no cap).
  const topeIp = leerTopeIp(env.MOTOR_MAX_CONN_IP);
  if (!topeIp.ok) return mal("seguridad", topeIp.error);
  // H2: MOTOR_VACIO_MIN = minutes completely empty before the world sleeps (exit 0); 0 or unset = never.
  const vacio = leerVacioMin(env.MOTOR_VACIO_MIN);
  if (!vacio.ok) return mal("dormir", vacio.error);
  // MOTOR_PLANTILLA: which template a NEW world is born from (plantillas/<name>; unset = taller). A world that exists is never re-born.
  const plantilla = plantillaDeArranque(env.MOTOR_PLANTILLA, env.MOTOR_MUNDO);
  if (!plantilla.ok) return mal("mundo", plantilla.error);
  // MOTOR_IDIOMA: the language a NEW world is born in (written into its aventura/ficha.json; unset = the template's).
  const idioma = idiomaDeNacimiento(env.MOTOR_IDIOMA);
  if (!idioma.ok) return mal("mundo", idioma.error);
  const opciones = {
    port: Number(env.PORT ?? 8790),
    host: env.HOST ?? "127.0.0.1",
    statsMs: Number(env.STATS_MS ?? 30000),
    maxConexionesIp: topeIp.max, proxyConfiable: env.MOTOR_PROXY_CONFIABLE === "si", // O4a: per-address connection cap
    qa: env.MOTOR_QA === "1", // QA1 (D-130): this server allows QA mode (told in /status); remote passes come later
    construir: env.MOTOR_CONSTRUIR === "todos" ? "todos" as const : "nadie" as const, // H1: who may build in a NEW world (then its stored roles: /construir)
    condicionesFuente: env.MOTOR_CONDICIONES_FUENTE, condicionesFuenteMs: intervaloDeEntorno(env.MOTOR_CONDICIONES_FUENTE_MIN), // condiciones/w4: where the community's norms are pulled from (https URL, else the file's `comunidad.fuente`), every N minutes (≥ 5)
    condicionesPuerta: puertaDeEntorno(env.MOTOR_CONDICIONES_PUERTA), // condiciones/c2: the gate of the conditions of entry (si|no; unset = the file, else off)
    voz: env.MOTOR_VOZ !== "no", // U10: microphones on in a NEW world (then its stored setting: /voz)
    pase: pase.pase, // H3b: MOTOR_PASE_CLAVE / MOTOR_PASE_MUNDO / MOTOR_PASE_ORG (none = passes ignored)
    privado: privado.privado,
    www: env.WWW_DIR || null, // C1: the built page served by the engine itself
  };
  return {
    ok: true as const,
    opciones,
    vacioMin: vacio.minutos,
    plantilla,
    idiomaNuevo: idioma.idioma,
    carpetaMundo: env.MOTOR_MUNDO, // C2: the world folder
    pedirLoopback: env.MOTOR_PEDIR_LOOPBACK === "1",
    sinFunciones: env.SIN_FUNCIONES === "1",
    puertoEnlace: env.MOTOR_ENLACE_PUERTO,
    bajoServicio: !!env.INVOCATION_ID, // under systemd
    salirAlReiniciar: env.MOTOR_REINICIO === "salir",
    salirSiStdinCierra: env.MOTOR_SALIR_SI_STDIN_CIERRA === "1",
  };
}

/** Where the world's parts live: the old variables win when set, else the world folder `c`, else the run-from-a-checkout places. */
export function leerRutas(env: Env, c: Carpeta | null) {
  const datos = env.DATOS_DIR || c?.datos || ".run/datos";
  return {
    datos,
    entorno: env.MUNDO_DIR || c?.entorno || null,
    aventura: env.AVENTURA_DIR === "" ? null : (env.AVENTURA_DIR ?? c?.aventura ?? "aventuras/ejemplo"), // J5: quests, people, things (AVENTURA_DIR= for none)
    sesiones: env.SESIONES_DIR || c?.sesiones || "informes/sesiones", // T1: how each player entered
    subidas: env.ACTIVOS_DIR || `${datos}/activos`, // H9: uploaded files by sha256, next to the saved world; activos/ is always served
    apps: env.APPS_DIR === "" ? null : (env.APPS_DIR ?? (c ? join(c.raiz, "apps") : null)), // M19: the world's apps (one folder each); APPS_DIR= for none
  };
}
