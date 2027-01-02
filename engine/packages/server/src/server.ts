// server: one instance process. HTTP + WebSocket on one port, the Instance (authority) behind, 20 Hz loop.
//   WebSocket upgrade on any path (Caddy passes /ws) · GET /health · GET /metrics (JSON, see metrics.ts)
//   GET /sesiones (T1: how each connected player entered; like /metrics, this machine only (rutas.ts); `carpeta` is the folder's NAME, never its disk path: SEC2)
//   /mundo (download the world as a zip, upload one: mundo-zip.ts; only with the administration code)
// The sockets' end is websocket.ts; the tick loop and the periodic jobs are bucle-mundo.ts.
import { createServer } from "node:http";
import { pathToFileURL } from "node:url";
import { lockServer, serverRoot } from "./world-lock.ts";
import { serverLifecycle } from "./server-lifecycle.ts";
import type { IncomingMessage, Server, ServerResponse } from "node:http";
import { existsSync, readFileSync, statSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { signer } from "./secret.ts";
import { crearRecibos } from "./recibos.ts"; // N10: digital goods' ownership receipts
import { randomBytes, randomInt } from "node:crypto";
import { join } from "node:path";
import { hex } from "../../core/src/index.ts";
import { REFERENCE, referenceRecording, replayFingerprint, SOLIDS_MAX, TICK_HZ } from "../../sim/src/index.ts";
import type { SpawnArea } from "../../sim/src/index.ts";
import { Instance } from "../../instance/src/index.ts";
import type { Suelo } from "../../instance/src/index.ts";
import { construirMalla } from "./colision-mundo.ts";
import { CIERRE_LENTO, CIERRE_LLENO, CIERRE_REEMPLAZO, CIERRE_ROLES, CIERRE_SILENCIO, CIERRE_TOPE_IP } from "../../net/src/index.ts";
import type { HttpReply, ServerPart } from "../../feature/src/index.ts";
import type { Libro } from "./eventos.ts";
import { buildMetrics } from "./metrics.ts";
import { crearBucleMundo } from "./bucle-mundo.ts";
import { bytesEnviados, crearConexiones } from "./websocket.ts";
import { entorno, Runtime } from "./runtime.ts";
import { KEEP_DAYS, Sesiones } from "./sesiones.ts";
import { FileStorage } from "./datos.ts";
import { Activos, BIBLIOTECA } from "./activos.ts";
import { archivoHashes, CacheHashes } from "./manifiesto.ts";
import { avataresDelMundo } from "./avatares-mundo.ts";
import { infoVrm, motivoAvatarPropio } from "./vrm.ts";
import { leerMundo } from "./mundo.ts";
import { Subidas } from "./subidas.ts";
import { crearQuienEnvia } from "./subida-qa.ts";
import { CopiaMundo } from "./mundo-zip.ts";
import { Pagina } from "./pagina.ts";
import { viajeDeFicha } from "../../schema/src/viaje.ts";
import { infoMotor, semverMotor } from "./version.ts";
import type { Motor } from "./version.ts";
import { nombreDe } from "../../instance/src/identidad.ts";
import { leerFicha, leerInterfaz, leerTema, lectorAventura } from "./aventura.ts";
import { listaDePruebas } from "./qa-lista.ts";
import { crearQaAuto, puertaDeMisiones } from "./qa-auto.ts";
import { idiomaDelMundo } from "./idiomas.ts";
import { leerMapa } from "../../schema/src/mapa-lector.ts"; // Map v2: the world's declared points of interest (ficha.json `mapa`)
import { crearFichaViva } from "./ficha-viva.ts"; // H7: the ficha while running (the owner edits it from the settings panel)
import { leerCondiciones, PUERTA_POR_DEFECTO } from "./condiciones.ts";
import { crearPuertaCondiciones } from "./condiciones-puerta.ts"; // condiciones/c2: the gate
import { conApps, conEnlace, conFicha } from "../../feature/src/index.ts"; // funciones/f1: the switches piece the features bring
import type { Pedir } from "./pedir-fuera.ts";
import { elegirFuente, iniciarFuente, ESPERA_ARRANQUE_MS } from "./condiciones-fuente.ts"; // condiciones/w4: the community's norms, pulled
import { crearRoles } from "./roles-mundo.ts";
import { jsonEnVoz, vozDe } from "./idioma-salida.ts";
import { crearPersonas } from "./personas.ts";
import { ajustesDeServidor } from "./ajustes-servidor.ts";
import { crearAgentesHttp } from "./agentes-http.ts";
import type { ConfigPase } from "./pase.ts";
import type { Who } from "../../instance/src/index.ts";
import { crearHabitantesGestion } from "./habitantes.ts";
import { crearHabitantesHttp } from "./habitantes-http.ts";
import { crearFuncionesHttp } from "./funciones-http.ts";
import { leerApps, listaDeApps } from "./apps.ts"; // M19: the world's apps/ folder, read and validated
import { crearEjecutorApps } from "./apps-ejecutar.ts"; // M20: each app's main.ts runs in the SES sandbox (CPU and memory caps, hot reload)
import type { EjecutorApps } from "./apps-ejecutar.ts";
import { crearFrenoAdmin } from "./freno.ts";
import { crearAppsHttp } from "./apps-http.ts"; // M20: the admin door that edits and reloads a script
import { MODELO_POR_DEFECTO } from "../../agent/src/cerebro.ts";
import { crearPuerta } from "./puerta.ts";
import { ColaOptimizar } from "./optimizar-cola.ts";
import type { Metrics } from "./metrics.ts";
import { fallosSync } from "../../agent/src/duradero-sync.ts";
import { crearRutasPublicas } from "./rutas-publicas.ts"; // A05-M11 (who reaches each route): rutas.ts
import { crearPuertasQA } from "./montar-qa.ts";

export type ServerOptions = {
  cambioOcupacion?: (ocupados: number) => void; // Live visitors (including linked games), not autonomous residents.
  port: number;          // 0 = any free port (tests)
  host: string;
  maxPlayers?: number;   // default 1000
  statsMs?: number;      // console summary period; default 30000
  bufferMax?: number;    // BP1: bytes waiting in one socket's send buffer above which its snapshot is skipped; default SNAPSHOT_BUFFER_MAX (64 KiB)
  atascoMs?: number;     // BP1: how long a socket may stay over that before it is cut with CIERRE_LENTO; default SNAPSHOT_STALL_MS (10 s)
  maxConexionesIp?: number; // O4a: connections one network address may hold at once; default CONEXIONES_POR_IP_DEFECTO (20), 0 = no cap (MOTOR_MAX_CONN_IP); a local socket with no forwarded address is never capped
  identidadesIpMin?: number; // A05-M4: new guest identities one address may be given per minute; default IDENTIDADES_IP_MIN, or maxConexionesIp when that is higher (0 there = no cap here either)
  proxyConfiable?: boolean; // O4a: every connection comes through the operator's reverse proxy: trust the last X-Forwarded-For entry (MOTOR_PROXY_CONFIABLE=si); else it is only believed from a local socket
  presentarseMs?: number; // how long a connection may stay at the door without saying who it is; default PRESENTARSE_MS
  silencioMs?: number;   // t_9cb3f636: how long a page that sends heartbeats may say nothing before it is dropped; default SILENCIO_MS (15 s: a frozen page is not a dead one)
  inactivoMin?: number;  // H1: minutes a person's page may go without REAL activity (a step, a jump, a key/click/touch/controller press the page reports; never heartbeats or neutral inputs) before that one connection is closed with CIERRE_INACTIVO, after a personal notice one minute earlier; fractions allowed (tests); 0 = never; default: env MOTOR_INACTIVO_MIN, else 30
  sampleMs?: number;     // byte-rate sample period (kbit/s window = 10 samples); default 1000
  version?: string;      // default: ENGINE_BUILD env, then ../VERSION (written by the installer), then "dev"
  features?: readonly ServerPart[]; // game features (J7): composition roots pass them in
  secret?: string;       // signs QR URLs etc. (api.sign); default: MOTOR_SECRET env; under 16 characters = none
  sesiones?: string | null; // T1: folder for the session log (one JSONL per UTC day); default null = keep in memory only
  datos?: string | null;    // S4: folder where the features' saved state and stores live; default null = memory only
  construir?: "todos" | "nadie"; // H1/H3: whether @todos builds in a NEW world (its roles are stored after that; /construir); default "nadie" (env MOTOR_CONSTRUIR)
  condicionesFuente?: string;    // condiciones/w4: where the community layer is downloaded from (https URL; "no" = never); default: env MOTOR_CONDICIONES_FUENTE, else `comunidad.fuente` of aventura/condiciones.json, else none
  pedir?: Pedir;                 // how the server asks outside (pedir-fuera.ts); default: public addresses only
  condicionesFuenteMs?: number;  // condiciones/w4: ms between downloads (the env path never goes under 5 minutes); default 15 minutes
  condicionesPuerta?: boolean;   // condiciones/c2: the gate of the conditions of entry (condiciones-puerta.ts): until someone accepts the mandatory norms they stay where they arrived and are not heard or read; default: env MOTOR_CONDICIONES_PUERTA (si|no), else the `puerta` of aventura/condiciones.json, else off
  voz?: boolean;                 // U10: whether microphones are relayed in a NEW world (stored after that; /voz); default: env MOTOR_VOZ, on unless "no"
  idioma?: string;               // language of what clients are told; default the world's (aventura/ficha.json)
  biblioteca?: string | null;    // H1: the house library served at /a/<sha256>.<ext>; default the repo's activos/ (null = none)
  subidas?: string | null;       // H1/H9: folder of uploaded files named <sha256>.<ext>; default null (= no uploads)
  subir?: { topesMB?: Partial<Record<string, number>>; totalMB?: number; porPersonaMB?: number; porDireccionMB?: number; trazoSinColocarMs?: number; barridoTrazosMs?: number }; // H9: smaller caps (tests); default ficheros.ts. J18b: how long an unplaced stroke file stays, and how often the server looks (tests)
  optimizar?: boolean;           // N22: lighter copies of uploaded .glb in the background (optimizar-cola.ts); default MOTOR_OPTIMIZAR !== "no"
  apps?: string | null;          // M19: the world's apps/ folder (one folder per app: app.json, main.ts, assets/); default null = none. Read at start; GET /apps lists them; their files join /a/; each main.ts runs in the SES sandbox (M20)
  vigilarApps?: boolean;         // M20: reload an app's script when its main.ts changes on disk; default true
  libro?: Libro;                 // MIS-248: the book of facts; its counters are exposed in /metrics.prom (none = no such lines)
  aventura?: string | null;      // J5: the adventure's folder (quests, people, things as text files); default null = none
  agentes?: string;              // P4: the secret that signs AI inhabitants' tickets (env MOTOR_AGENTES_SECRET); none or short = no inhabitants
  dominios?: readonly string[];  // ADR-080: the world's public names an outside agent signs (env MOTOR_DOMINIO, commas); none = the host each connection asks for
  admin?: string;                // the administration code for /mundo and /dueño (env MOTOR_ADMIN; main.ts also ADMIN_CODE); none or short = /mundo answers 403
  privado?: boolean;             // a private world: only its community enters (privado.ts); undefined = read MOTOR_PRIVADO from the environment
  pase?: ConfigPase | null;      // H3b: numinia.com's world pass (key, this world's id, org); undefined = read MOTOR_PASE_* from the environment; null = ignore passes
  panelOrigenes?: string;        // the panel's browser origins, comma list (panel-origenes.ts); default: env MOTOR_PANEL_ORIGENES, else https://numinia.com
  reiniciar?: () => void;        // after a world was uploaded and swapped in: the installed server exits (systemd starts it again)
  recargarHabitantes?: () => void; // told after /habitantes writes or deletes a file (default: `systemctl restart numinia-habitantes`, best effort)
  mundo?: string | null;         // C2: the world folder (MOTOR_MUNDO): a world upload swaps datos/ aventura/ entorno/ in it
  entorno?: string | null;       // the world's entorno/ folder (entorno.json, elementos.json): travels in the world's zip
  movimiento?: { andar?: number; correr?: number } | null;  // the world's pace in m/s (entorno.json `movimiento`, read by the composition root); none = the house's
  aparicion?: SpawnArea | null;  // where people appear (entorno.json `aparicion`, read by the composition root); none = the house square of 40 m
  temaHud?: "black-and-white" | null; // entorno.json `tema`, told in /status as `temaHud` (`tema` there is the ficha's look) so the page can dress its HUD; none = the house look, and /status has no key
  vuelo?: "nadie" | "constructores" | "todos" | null; // H2: entorno.json `vuelo` (read by the composition root); none = nobody flies
  suelo?: Suelo | null;          // D-045: entorno.json `sueloMinimo` + `vuelta` (read by the composition root); none = no void
  /** M7 embed mode: the `POST /espejo/embed` route (embed-espejo.ts) and whether the world turned the mode on (the page's files then carry CORS `*`, an opaque-origin page needs it). */
  embed?: { atender(method: string, path: string, req: IncomingMessage, res: ServerResponse): boolean; activo(): boolean };
  vozQA?: { topeMB?: number; totalMB?: number }; // QA: smaller caps for the voice pieces of POST /qa/voz (tests); default VOZ_QA_MAX_MB / VOZ_QA_TOTAL_MB
  clips?: { topeMB?: number; totalMB?: number }; // QA: smaller caps for the Graboso clips of POST /qa/clip (tests); default CLIP_QA_MAX_MB / CLIPS_QA_TOTAL_MB
  qa?: boolean; // QA1 (D-130): the server allows QA mode (MOTOR_QA=1, or started in QA mode locally). /status says `qa: true|false`; only then does a page offer the switch and a report keep its `qa` mark. Default off.
  espejo?: () => unknown; // what the page may know of the espejo (zones, which functions are on: features/espejo `vistaPublica`), told in /status; asked on each request because the features read their file when the instance starts, after these options are made; absent or null = no mirror
  enlaceDardos?: { servidor: string; diana: string } | null; // dardos enlazados (E1): the darts link this world's AR uses (dardos.json `enlace`, read by the composition root), told to the page in /status; null = off; undefined = not said (the page uses the house link)
  dondeCodigo?: string;          // where the administration code can be read (the /mundo page says it; never the code)
  www?: string | null;           // C1: the built page (WWW_DIR) served on / by the engine itself; null = none (Caddy or vite serve it)
  motor?: Motor;                 // build, full commit and image (version.ts); default infoMotor()
  metricasAbiertas?: boolean;    // A05-M11: /metrics, /metrics.prom and /sesiones also answer other machines; default: env MOTOR_METRICAS=abiertas, else this machine only
  log?: (line: string) => void;
};

/** WebSocket close code when the world's roles take someone out (taken out, banned, members only): don't reconnect. */
export { CIERRE_ROLES, CIERRE_REEMPLAZO };
/** H7: WebSocket close code when the world is full (its ficha `aforo`, or the engine's capacity): wait and try again. The
 * reason («lleno <inside>/<aforo>») is what the page turns into its message. Defined in net (the page reads it too). */
export { CIERRE_LENTO, CIERRE_LLENO, CIERRE_SILENCIO, CIERRE_TOPE_IP };
/** Largest POST body a feature route accepts. */
export const MAX_BODY = 4096;
/** A page opens its socket before it has finished loading and says who it is once it has: a slow phone may need most of this. */
export const PRESENTARSE_MS = 60_000;
/** One snapshot every this many ticks (limits.json snapshot_rate = TICK_HZ / this). */
export const SNAPSHOT_EVERY = 2;
/** The sampler's period: features' saved changes are flushed to disk this often (limits.json feature_saved_loss_on_crash). */
export const SAMPLE_MS = 1000;
/** Stopping: how long a request still being served (a slow download) may go on before it is cut. Under the 2 s main.ts gives the whole stop. */
export const CIERRE_HTTP_MS = 1000;

export type RunningServer = {
  port: number;
  inst: Instance;
  sesiones: Sesiones;
  datos: FileStorage | null;
  fingerprint: string;
  metrics(): Metrics;
  /** N22: the queue that makes the uploads' lighter copies (tests wait on it). */
  optimizar: ColaOptimizar;
  /** M20: the apps' scripts (their state, a handler call, a reload). */
  apps: EjecutorApps;
  /** Stop: what is kept goes to disk first; a request still being served has until CIERRE_HTTP_MS, then it is cut. */
  close(): Promise<void>;
  /** True only once `close` has written everything and the data folder took it (main.ts: the exit code). */
  guardado(): boolean;
};

export { wsTransport } from "./websocket.ts";

// The executable recovers swaps and writes the manifest BEFORE calling startServer.
// Reserve its root during module loading; library imports must not reserve anything.
const entryRoot = process.argv[1] && pathToFileURL(process.argv[1]).href === new URL("./main.ts", import.meta.url).href
  ? serverRoot(process.env.MOTOR_MUNDO, process.env.DATOS_DIR || ".run/datos") : null;
let entryLease = entryRoot ? await lockServer(entryRoot) : null;

export async function startServer(o: ServerOptions): Promise<RunningServer> {
  const root = serverRoot(o.mundo, o.datos);
  if (!root) return startInstance(o);
  const release = entryLease && root === entryRoot ? entryLease : await lockServer(root);
  if (release === entryLease) entryLease = null;
  try {
    const server = await startInstance(o);
    const close = server.close;
    let closing: Promise<void> | undefined;
    // Keep ownership through the final flush. If shutdown fails, fail closed until exit.
    server.close = () => closing ??= close().then(release);
    return server;
  } catch (error) {
    release();
    throw error;
  }
}

function startInstance(o: ServerOptions): Promise<RunningServer> {
  const log = o.log ?? ((l: string) => console.log(l));
  const aj = ajustesDeServidor(o, process.env); // the options left out, from the environment (ajustes-servidor.ts)
  const maxPlayers = o.maxPlayers ?? 1000;
  const motor: Motor = o.motor ?? (o.version ? { ...infoMotor(), build: o.version } : infoMotor());
  const version = o.version ?? motor.build;
  const semver = semverMotor();   // once: /status says which engine version this is (numinia.com reads it to know what a world understands)
  const born = performance.now();
  // ADR-074: what the world is called, from its own folder (aventura/ficha.json); none = the engine's defaults
  const { ficha: ficha0, problemas: fichaMal } = leerFicha(o.aventura ?? null);
  const ficha = ficha0; // the ficha AS IT WAS AT START (its tema and audio stay); the name, cover, avatar and aforo that people may change live are read from `fichaViva` below
  for (const p of fichaMal) log(`[ficha] no se carga: ${p}`);
  const { tema, problemas: temaMal } = leerTema(ficha?.tema); // how its page looks (an event's colours and titles); a bad value drops only itself
  for (const p of temaMal) log(`[ficha] ${p}: lo dejo fuera`);
  const { interfaz, problemas: interfazMal } = leerInterfaz(ficha?.interfaz); // which buttons it takes off the page (ocultar: ["gestos", "recoger-soltar"]); a bad name drops only itself
  for (const p of interfazMal) log(`[ficha] ${p}: lo dejo fuera`);
  const { mapa: mapaMundo, problemas: mapaMal } = leerMapa(ficha?.mapa); // Map v2: its points of interest and decorative characters (ficha.json `mapa`); a bad entry drops only itself
  for (const p of mapaMal) log(`[ficha] ${p}: lo dejo fuera`);
  // C1: its conditions of entry, from aventura/condiciones.json; none or broken = the house example (said in the log)
  const { condiciones: leidas, deFichero: condicionesPropias, problemas: condicionesMal } = leerCondiciones(o.aventura ?? null);
  const dicho = vozDe(o.idioma ?? idiomaDelMundo(o.aventura ?? null));
  const condiciones = condicionesPropias ? leidas : { ...leidas, capas: leidas.capas.map((c) => ({ ...c, puntos: c.puntos.map((p) => ({ ...p, titulo: dicho(p.titulo), texto: dicho(p.texto) })) })) };
  for (const p of condicionesMal) log(`[condiciones] no se carga, uso las de la casa: ${p}`);
  log(`[condiciones] ${condicionesPropias ? "del mundo" : "de la casa"}: ${condiciones.capas.map((c) => `${c.capa} ${c.version} (${c.puntos.length})`).join(" → ")}`);
  // c2: the gate. Off unless asked (without the bubble of c3 nobody could accept and the world would stay shut): the option (or MOTOR_CONDICIONES_PUERTA),
  // then funciones.json `normas` (f1: the world's own switch, flipped live), then the `puerta` of condiciones.json, then the default.
  const enlaceFunciones = (o.features ?? []).find(conEnlace)?.enlace ?? null; // f1: the features' `funciones` piece, if this server runs it
  const normasEscritas = enlaceFunciones?.normasEscritas();
  const puertaActiva = o.condicionesPuerta ?? normasEscritas ?? condiciones.puerta ?? PUERTA_POR_DEFECTO;
  const puertaCondiciones = crearPuertaCondiciones({ condiciones, activa: puertaActiva, log });
  log(`[condiciones] puerta ${puertaActiva ? "ENCENDIDA: nadie se mueve, habla ni construye hasta aceptar las normas obligatorias" : "apagada (MOTOR_CONDICIONES_PUERTA=si, \"normas\": true en funciones.json o \"puerta\": true en condiciones.json la enciende)"}${o.condicionesPuerta !== undefined ? " · fijada por el entorno del servidor" : normasEscritas !== undefined ? " · según funciones.json" : ""}`);
  const pagina = o.www ? new Pagina(o.www, { titulo: ficha?.nombre ?? null }) : null; if (pagina && o.embed) pagina.cors = o.embed.activo; // C1: the page from the engine itself (one port per world)

  const t0 = performance.now();
  const refHash = replayFingerprint(referenceRecording(REFERENCE.seed, REFERENCE.ticks, REFERENCE.n));
  const refMs = Math.round(performance.now() - t0);
  const sesiones = new Sesiones({ dir: o.sesiones ?? null, log });
  const datos = o.datos ? new FileStorage(o.datos, log) : null;
  // I1: guest tokens are signed with the server's secret; without one, with a secret made now (guests are
  // then new after every restart, and the log says so)
  const secret = aj.secreto;
  let identitySign = signer(secret);
  if (!identitySign("probe")) { identitySign = signer(randomBytes(24).toString("hex")); log("[identidad] sin MOTOR_SECRET: los invitados no se reconocen después de reiniciar"); }
  // H3: the world's roles are numinia.com's (roles.ts, roles-mundo.ts): every permission check asks them; a visitor is
  // «@todos», whose «build-in-worlds» the world keeps (--construir / MOTOR_CONSTRUIR only seeds a new world; /construir)
  const construir = o.construir ?? "nadie";
  // H3b: numinia.com's world pass. Settings come from MOTOR_PASE_CLAVE / _MUNDO / _ORG / _ALGORITMOS / _EMISOR (or `o.pase`); a key that is set but
  // wrong stops the start (fail closed: never a world that thinks it checks passes and does not); no key = passes ignored.
  const cfgPase = aj.pase;
  if (!cfgPase.ok) return Promise.reject(new Error(cfgPase.error));
  // the panel's origins are read with or without a pass key (/apps also takes the admin code); a wrong value stops the start
  const cfgPanel = aj.panel;
  if (!cfgPanel.ok) return Promise.reject(new Error(cfgPanel.error));
  const origenesPanel = cfgPanel.origenes;
  // a private world (MOTOR_PRIVADO=si): only its community enters; it needs the passes, and a wrong value stops the start (fail closed)
  const cfgPrivado = aj.privado;
  if (!cfgPrivado.ok) return Promise.reject(new Error(cfgPrivado.error));
  if (cfgPrivado.privado) log("[privado] mundo privado: solo entra su comunidad (pase de numinia.com con «enter-worlds» o rol del mundo)");
  log(cfgPase.pase ? `[pase] el mundo «${cfgPase.pase.mundo}» acepta pases de ${cfgPase.pase.emisor} (clave ${cfgPase.pase.clave.kid}${cfgPase.pase.org ? `, organización ${cfgPase.pase.org}` : ""}, firma ${cfgPase.pase.algoritmos.join(",")})` : "[pase] sin MOTOR_PASE_CLAVE: los pases de numinia.com se ignoran (todos entran como invitados)");
  const lector = lectorAventura(o.aventura ?? null, log); // the world's own files and nothing else: QA mode adds no content (docs/extender/modo-qa.md)
  // P4: who may enter as an AI inhabitant = the habitantes/ of the adventure, with a ticket of the agents' secret.
  // Its own door (GET/POST/DELETE /habitantes, camino A of «Add an AI») writes and deletes those files and reads
  // the folder again; the separate service that walks and talks them (numinia-habitantes) only reads it at its own
  // start, so a change here calls `recargarHabitantes` once it loads (default: restart that service; env
  // MOTOR_HABITANTES_SIN_RECARGA=1 to skip it, e.g. in tests). `puertaRef` (an id taken by the OTHER kind of AI,
  // agentes/) is filled in once `puerta` exists just below, breaking the chicken-and-egg between the two doors.
  const puertaRef: { puerta: ReturnType<typeof crearPuerta> | null } = { puerta: null };
  const hab = crearHabitantesGestion({
    aventura: o.aventura ?? null, agentesExternos: () => new Set(puertaRef.puerta?.agentes.map((a) => a.id) ?? []),
    recargar: o.recargarHabitantes ?? (aj.habitantesSinRecarga ? undefined : () => {
      try { execFileSync("systemctl", ["restart", "numinia-habitantes"], { stdio: "ignore" }); } catch (e) { log(`[habitantes] no he podido recargar numinia-habitantes: ${(e as Error).message}`); }
    }), log,
  });
  // P5a / «Add an AI» historia 2: whether THIS machine can think (a provider key is configured) and which model —
  // the same variables as the inhabitants' service (packages/agent/src/main.ts); the key itself never leaves
  // ajustes-servidor.ts (only the boolean and the model id reach /status).
  const cerebroEstado = { pensar: aj.pensar, modelo: aj.modeloCerebro || MODELO_POR_DEFECTO };
  // ADR-080: outside agents = the adventure's agentes/ (their public keys); they sign their own a2 tickets
  const dominios = aj.dominios;
  const puerta = crearPuerta({ aventura: o.aventura ?? null, habitantes: () => new Set(hab.habitantes.map((h) => h.id)), dominios, log });
  puertaRef.puerta = puerta;
  if (puerta.leer()) log(`[agentes] agentes de fuera que pueden entrar: ${puerta.agentes.map((x) => `${x.nombre} (${x.id}${x.rol ? `, rol ${x.rol}` : ""})`).join(", ")}${dominios.length ? ` · el mundo firma como ${dominios.join(", ")}` : ""}`);
  const idioma = o.idioma ?? idiomaDelMundo(o.aventura ?? null), voz = vozDe(idioma);
  const conexiones = crearConexiones({ o, log, voz, inst: () => inst }); // the sockets' end (websocket.ts)
  const frenoAdmin = crearFrenoAdmin(); // one count of wrong administration codes for /dueño, /mundo and /apps
  const roles = crearRoles({ idioma, freno: frenoAdmin,
    personas: () => personas,
    construir: construir === "todos", voz: aj.voz, admin: aj.admin, log, origen: conexiones.origenDeEntidad, nacida: (e) => inst.nacida(e), firmar: identitySign, pase: cfgPase.pase, privado: cfgPrivado.privado, puerta,
    habitante: (id) => { const h = hab.habitantes.find((x) => x.id === id); return h ? { escalon: h.escalon, modelo: h.cerebro?.modelo ?? cerebroEstado.modelo, ...(h.apariencia && activos.buscar(h.apariencia.modelo, "glb") ? { apariencia: h.apariencia } : {}), ...(h.apariencia?.objeto ? { objeto: h.apariencia.objeto } : {}) /* the planted object it replaces is hidden even when the robot stands in for a missing .glb: still ONE body. No .glb on this server: the robot, never an invisible body */ } : undefined; }, // t_5096d6f4: the eyes of an inhabitant say the size of its model
    cerrar: conexiones.cerrarPorRoles,
  });
  // f1: the «normas» switch exists only if this world has conditions of entry (its own file, a community source, or the gate forced from outside); then the gate's feature is always there (who accepted is kept even while it is off)
  const fuenteElegida = elegirFuente(o.condicionesFuente, o.aventura ?? null, log);
  const normasConInterruptor = !!enlaceFunciones && (condicionesPropias || o.condicionesPuerta !== undefined || fuenteElegida !== undefined);
  enlaceFunciones?.conectar({
    normas: normasConInterruptor ? { fija: o.condicionesPuerta !== undefined, activa: () => puertaCondiciones.activa, poner: (si) => { puertaCondiciones.fijar(si); inst.puertaCambiada(si); log(`[condiciones] puerta ${si ? "ENCENDIDA desde el mundo: solo se pide a quien llegue después; quien ya está dentro sigue" : "APAGADA desde el mundo: quien leía las normas entra"}`); } } : null,
    presentes: (o.features ?? []).map((p) => p.feature.id),
  });
  // QA mode (MIS1): the server notes what it sees the tester do (qa-auto.ts); the tester's verdict stays apart. The test adventures are the world's own, if any
  const qaAuto = o.qa === true && o.features?.length ? crearQaAuto({ idioma: idiomaDelMundo(o.aventura ?? null), lista: listaDePruebas(lector), movimiento: o.movimiento ?? null, aparato: (e) => sesiones.aparatoDe(e), anota: (e, d) => sesiones.auto(e, d), completar: puertaDeMisiones(o.features) }) : null;
  const funciones = o.features?.length ? [...o.features, roles.part, ...(qaAuto ? [qaAuto.part] : []), ...(puertaActiva || normasConInterruptor ? [puertaCondiciones.part] : [])] : o.features; // the gate keeps what people accepted in a feature of its own, only when it is on; no features (bare tests) = the pre-J7 wire
  const guardado = datos?.preparar(funciones ?? []);
  if (guardado && !guardado.ok) {
    return Promise.reject(new Error(guardado.issues.map((i) => `${i.path}: ${i.message}`).join("; ")));
  }
  const puede = (who: Who | null, accion: string) => roles.puede(who, accion);
  const activos = new Activos(o.biblioteca === undefined ? BIBLIOTECA : o.biblioteca, o.subidas ?? null, log);
  activos.precalentar();
  // M19: the apps (a bad app is left out and the log says where and why); M20: each good app's main.ts runs in the SES sandbox below
  const apps = leerApps(o.apps ?? null);
  for (const r of apps.rechazadas) for (const i of r.issues) log(`[apps] no se carga «${r.id}»: ${i.path}: ${i.message}`);
  for (const a of apps.apps) activos.agregar(join(a.carpeta, "assets"));
  if (o.apps && (apps.apps.length || apps.rechazadas.length)) log(`[apps] ${apps.apps.length} cargada${apps.apps.length === 1 ? "" : "s"}${apps.rechazadas.length ? `, ${apps.rechazadas.length} rechazada${apps.rechazadas.length === 1 ? "" : "s"}` : ""} (${o.apps})`);
  const ejecutor = crearEjecutorApps({ apps: apps.apps, log, decir: voz, vigilar: o.vigilarApps, cable: (o.features ?? []).find(conApps)?.apps });
  if (apps.apps.some((a) => a.main)) (o.features ?? []).find(conApps)?.apps.conectar(ejecutor.alDisparar); // A10-M1: no scripts = the cable is never told to call anybody
  const scriptsListos = ejecutor.arrancar().catch((e) => log(`[apps] los scripts no arrancaron: ${(e as Error).message}`)); // M20: the worlds listens once the scripts are up (a script that fails to start is reported, never blocks)
  const optimizar = new ColaOptimizar(activos, log, aj.optimizar); // N22
  const hashes = new CacheHashes(archivoHashes(o.subidas ?? null)); // M16: the sha256 of every file the manifest lists, kept while the file does not change
  // E3: the world's own avatars (entorno/avatares.json → files in datos/activos/, checked now with the same VRM reader the uploads use); none = nothing told, the world as always
  const avataresMundo = o.entorno ? avataresDelMundo(leerMundo(o.entorno, log), (h, ext) => activos.buscar(h, ext), log) : [];
  optimizar.repasar();
  if (o.aventura) log(`[aventura] ${o.aventura}${existsSync(o.aventura) ? "" : " (no existe: el mundo arranca sin aventura)"}`);
  const agentesSign = signer(aj.agentes);
  const agentes = agentesSign("probe") ? { sign: agentesSign, nombre: (id: string) => hab.habitantes.find((h) => h.id === id)?.nombre ?? null } : undefined;
  if (hab.habitantes.length) log(`[habitantes] ${hab.habitantes.map((h) => h.nombre).join(", ")}${agentes ? "" : " — sin MOTOR_AGENTES_SECRET: no podrán entrar como IA"}`);
  // the cover: a picture this server has (library or datos/activos/); one it does not have is said once and left out
  const [portadaSha, portadaExt] = ficha?.portada?.split(".") ?? [];
  const portada0 = portadaSha && activos.buscar(portadaSha, portadaExt) ? `/a/${ficha!.portada}` : null;
  if (ficha) log(`[ficha] el mundo se llama «${ficha.nombre}»${ficha.portada ? (portada0 ? `, portada ${portada0}` : `; su portada ${ficha.portada} no está en este servidor (súbela al mundo): no la enseño`) : ""}`);
  // H7: how many may be inside at once = the world's aforo (its ficha) under the engine's capacity; everyone counts (people and AIs)
  if (ficha?.aforo) log(`[ficha] aforo ${ficha.aforo} persona${ficha.aforo === 1 ? "" : "s"}${ficha.aforo > maxPlayers ? ` (el motor admite ${maxPlayers}: ese es el tope)` : ""}${ficha.avatar ? ` · avatar de todos: ${ficha.avatar}` : ""}`);
  else if (ficha?.avatar) log(`[ficha] avatar de todos: ${ficha.avatar}`);
  // H7 (settings panel): the owner changes the title, cover, default avatar and limit live; the file (aventura/ficha.json) is written and these follow it
  const fichaViva = crearFichaViva({ aventura: o.aventura ?? null, ficha, maxPlayers, tieneImagen: (h, ext) => !!activos.buscar(h, ext), dentro: () => { try { return inst.conns.length; } catch { return 0; } }, log, // (the feature asks once while the instance is still being built)
    alCambiarNombre: (n) => { if (pagina) pagina.titulo = n; } });
  const aforo = (): number => fichaViva.aforo();
  const fichaPublica = () => {
    const f = fichaViva.ficha(), [sha, ext] = f?.portada?.split(".") ?? [];
    const portada = sha && activos.buscar(sha, ext) ? `/a/${f!.portada}` : undefined;
    return f ? { nombre: f.nombre, descripcion: f.descripcion, ...(typeof f.idioma === "string" ? { idioma: f.idioma } : {}), portada, tema: tema ?? undefined, ...(interfaz ? { interfaz } : {}), ...(mapaMundo ? { mapa: mapaMundo } : {}), avatar: f.avatar, aforo: aforo(), ...(ficha?.audio ? { audio: ficha.audio } : {}), ...(viajeDeFicha(f) ? { viaje: viajeDeFicha(f) } : {}) } : { aforo: aforo() };
  };
  // the world's own loading-screen picture (ficha `carga`): only when the file is in this server; a heavy one is said in the log, not refused
  if (pagina) pagina.carga = () => {
    const f = fichaViva.ficha(), [sha, ext] = f?.carga?.split(".") ?? [];
    return sha && activos.buscar(sha, ext) ? { url: `/a/${f!.carga}`, credito: f!.carga_credito } : null;
  };
  { const [sha, ext] = ficha?.carga?.split(".") ?? [], ruta = sha ? activos.buscar(sha, ext) : null;
    if (ficha?.carga) log(ruta ? `[ficha] pantalla de carga propia /a/${ficha.carga} (${Math.round(statSync(ruta).size / 1024)} kB${statSync(ruta).size > 150 * 1024 ? "; pesa más de 150 kB: un móvil la espera, mejor un webp ligero" : ""})` : `[ficha] su imagen de carga ${ficha.carga} no está en este servidor: queda la luna`); }
  if (pagina) pagina.viaje = () => viajeDeFicha(fichaViva.ficha()); // EFX1: the journey of the loading screen, in every page's first paint, live as the owner changes it
  if (pagina) pagina.portada = () => { const p = fichaPublica(); return "portada" in p ? p.portada ?? null : null; }; // MIS-265: the cover in every page's og:image, live as the owner changes it
  (o.features ?? []).find(conFicha)?.ficha.conectar({ ajustes: fichaViva.ajustes, cambiar: fichaViva.cambiar, compartir: fichaViva.compartir });
  if (o.suelo) log(`[mundo] suelo mínimo ${o.suelo.minimo} m: bajo él se vuelve a la última posición segura${o.suelo.vuelta ? ` (punto de vuelta ${o.suelo.vuelta.x}, ${o.suelo.vuelta.y}, ${o.suelo.vuelta.z})` : ""}`);
  if (o.aparicion) log(`[mundo] la gente aparece en el cuadrado de ${2 * o.aparicion.radio} m centrado en (${o.aparicion.x}, ${o.aparicion.z})`);
  // N10: digital goods' receipts, signed with a key derived from the world's secret (none without MOTOR_SECRET: no goods)
  const recibos = crearRecibos(secret, dominios[0]?.trim() || "local");
  if (recibos) log(`[bienes] los recibos de este mundo los firma ${recibos.emisor}`); else log("[bienes] sin MOTOR_SECRET este mundo no da bienes digitales (no tiene con qué firmar sus recibos)");
  const leerActivo = (h: string, ext: string): Uint8Array | null => { const ruta = activos.buscar(h, ext); if (!ruta) return null; try { return readFileSync(ruta); } catch { return null; } }; // M6 h8: /a/<sha256>.<ext>'s own bytes, for the world's collision mesh
  const inst = new Instance({ seed: 42, capacity: maxPlayers + 24, k: 50, snapshotEvery: SNAPSHOT_EVERY, reference: { ...REFERENCE, hash: refHash }, features: funciones, idioma: idiomaDelMundo(o.aventura ?? null), sign: signer(secret), log, onReport: (e, r) => { if (o.qa !== true && "qa" in r) { const { qa: _marca, ...sinMarca } = r; r = sinMarca; } if (sesiones.informe(e, r) && qaAuto && r.k === "prueba") qaAuto.veredicto(e, String(r.clave), String(r.veredicto)); }, storage: datos ?? undefined, identitySign, exigirIdentidad: true, alEntrar: conexiones.paraLaInstancia.alEntrar, billeteRechazado: conexiones.paraLaInstancia.billeteRechazado, random: () => randomInt(0, 32) / 32, puede, credencial: roles.credencial, nuevaIdentidad: conexiones.paraLaInstancia.nuevaIdentidad, renovarPase: roles.renovar, reemplazar: conexiones.paraLaInstancia.reemplazar, bufferMax: o.bufferMax, atascoMs: o.atascoMs, inunda: conexiones.paraLaInstancia.inunda, lento: conexiones.paraLaInstancia.lento, activo: (h, ext) => activos.buscar(h, ext) !== null, avatarPropio: (h, ext) => ext !== "vrm" ? null : motivoAvatarPropio(infoVrm(leerActivo(h, ext) ?? new Uint8Array(0)), avataresMundo.some((a) => a.sha256 === h)), medidas: (h, ext) => activos.medidas(h, ext), trazoPuntos: (h) => activos.trazoPuntos(h), tamano: (h, ext) => activos.tamano(h, ext), aventura: lector, agentes, externos: { verificar: puerta.verificar }, recibos: recibos ?? undefined, sinVoz: () => !roles.voz, escenario: (e) => roles.enEscenario(inst.who(e)?.id), oye: (de, a) => roles.oye(inst.who(de), inst.who(a)), aparicion: o.aparicion ?? null, movimiento: o.movimiento ?? null, suelo: o.suelo ?? null, vuelo: o.vuelo ?? "nadie", construirMalla: construirMalla(leerActivo), condiciones: puertaCondiciones, hecho: o.libro ? (t, d) => { o.libro!.registrar(t, d); } : undefined }); // U10: the world's voice setting (MOTOR_VOZ=no seeds it off; /voz); BP1: `lento` ends a socket that never drains (its close frame cannot leave either: terminated after a second, counted as «lento»); M6 h8: malla things build the world's mesh
  // condiciones/w4: the community's norms arrive by themselves (copy in aventura/condiciones-comunidad.json, then a download every few minutes); whoever arrives next is offered the newest
  const fuenteCondiciones = iniciarFuente({ dir: o.aventura ?? null, base: condiciones, fuente: fuenteElegida, log, intervaloMs: o.condicionesFuenteMs, pedir: o.pedir, poner: (c, motivo) => { puertaCondiciones.poner(c); if (motivo === "nueva") inst.ofrecerCondiciones(); } });
  const primeraFuente = !fuenteCondiciones.activa ? Promise.resolve() : fuenteCondiciones.conCopia ? (void fuenteCondiciones.actualizar(), Promise.resolve()) : fuenteCondiciones.actualizar(ESPERA_ARRANQUE_MS).then(() => {}); // with no copy yet the first listening waits a few seconds for the first answer
  // who is sending an upload: the same answer for every door (subida-qa.ts)
  const quienEnvia = crearQuienEnvia(identitySign, () => inst.conns);
  // H9: uploads (PUT /a/<sha256>.<ext>) by whoever may build; the page shows its guest token (I1) to say who it is
  const subidas = new Subidas({
    dir: o.subidas ?? null, activos, log, topesMB: o.subir?.topesMB, totalMB: o.subir?.totalMB, porPersonaMB: o.subir?.porPersonaMB, porDireccionMB: o.subir?.porDireccionMB,
    origen: (req, who) => (roles.avalada(who.id) ? null : conexiones.origenDe(req)),
    quien: (token) => { // connected now: its name and entity (H3: roles per identity)
      const q = quienEnvia(token);
      return q && { who: q.conexion?.who ?? { id: q.id, nombre: nombreDe(q.id) }, entity: q.conexion?.entity ?? -1 };
    },
    puede: (who, entity) => !(puertaCondiciones.activa && (entity >= 0 ? inst.puertaCerrada(entity) : !puertaCondiciones.abierta(who))) && roles.motivoFuera(who.id) === null
      && (entity >= 0 ? inst.conns.some((c) => c.entity === entity && c.who?.id === who.id) && inst.features.puede(entity, "construir") : puede(who, "construir")), // A07-M11D: connected = with the features' limits; the same question every building intent asks (api.puede); c2: and the gate is open for them
    guardado: (hash, tipo) => optimizar.pedir(hash, tipo), // N22: its lighter copy, in the background
  });

  const personas = crearPersonas({ inst, subidas, datos });

  const { clipsQA, vozQA, finQA, guionQA } = crearPuertasQA({ o, sesiones, inst, log, quienEnvia }); // POST /qa/* (montar-qa.ts)

  // The lifecycle is ready before the listener starts accepting uploads.
  const copia = new CopiaMundo({
    datos: o.datos ?? null, subidas: o.datos ? (o.subidas ?? null) : null, admin: aj.admin, version, log, proxyConfiable: o.proxyConfiable, freno: frenoAdmin,
    aventura: o.aventura ?? null, entorno: o.entorno ?? null, mundo: o.mundo ?? null, dondeCodigo: o.dondeCodigo, idioma: o.idioma ?? idiomaDelMundo(o.aventura ?? null), motor: { ...motor, build: version },
    validar: (dir) => new FileStorage(dir).prepararPorTramos(funciones ?? []), // same check as the start-up, on the extracted tree, in slices so the tick keeps running
    vaciar: async () => {
      await datos?.flush();
      if (datos && !datos.salud().ok) throw new Error("Storage is not healthy");
    }, apagar: () => lifecycle.beforeSwap(),
    reiniciar: o.reiniciar ?? (() => log("[mundo] mundo cambiado: reinicia el servidor para usarlo")),
  });

  const runtime = new Runtime(), env = entorno();
  const bucle = crearBucleMundo({ o, log, inst, runtime, sesiones, datos, subidas, ocupacion: conexiones.actualizarOcupacion }); // bucle-mundo.ts
  // failures of everything that is saved; `ok` stays the saved data's folder (an upload or a clip that fails is told to whoever sent it)
  const guardado_ = () => {
    const d = datos?.salud();
    return { ok: d?.ok ?? true, fallos: (d?.fallos ?? 0) + subidas.stats.fallos + sesiones.stats.fallosDeEscritura + clipsQA.stats.fallos + vozQA.stats.fallos + finQA.stats.fallos + fallosSync.n + (o.libro?.fallos?.() ?? 0) };
  };
  const metrics = () => buildMetrics({
    version, uptimeMs: performance.now() - born, tick: inst.sim.tick, tickHz: TICK_HZ, people: inst.conns.length,
    capacity: aforo(), ...bucle.medidas(), mem: process.memoryUsage(),
    runtime: runtime.window(), entorno: env, counts: conexiones.counts, cierres: conexiones.cierres, bytesTotal: bytesEnviados(),
    guardado: guardado_(), erroresDe: inst.features.erroresDe, piezasStats: inst.features.stats, snapshotsSaltados: inst.snapshotsSaltados,
    vozOmitidas: inst.vozStats.omitidas, pantallaOmitidas: inst.pantallasVivas.stats.omitidas,
    solidos: { total: inst.solidosTotales, perdidos: inst.solidosPerdidos, tope: SOLIDS_MAX },
    entradasDescartadas: inst.entradasDescartadas,
  });

  const json = (res: ServerResponse, code: number, body: unknown) => {
    res.writeHead(code, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
    res.end(JSON.stringify(body));
  };
  const reply = (res: ServerResponse, r: HttpReply) => {
    const type = r.type ?? "json";
    const ct = type === "html" ? "text/html; charset=utf-8" : type === "text" ? "text/plain; charset=utf-8" : "application/json; charset=utf-8";
    res.writeHead(r.status ?? 200, { "content-type": ct, "cache-control": r.cache ?? "no-store", ...(r.cors ? { "access-control-allow-origin": "*" } : {}) });
    res.end(type === "json" ? JSON.stringify(r.body) : String(r.body));
  };
  const agentesHttp = crearAgentesHttp({ origenesPanel, pase: cfgPase.pase, agentes: () => roles.agentes, log });
  const habitantesHttp = crearHabitantesHttp({ origenesPanel, pase: cfgPase.pase, habitantes: () => hab, log });
  const funcionesHttp = crearFuncionesHttp({ origenesPanel, pase: cfgPase.pase, enlace: () => enlaceFunciones, log });
  const appsHttp = crearAppsHttp({ origenesPanel, pase: cfgPase.pase, admin: aj.admin, ejecutor: () => ejecutor, log, proxyConfiable: o.proxyConfiable, freno: frenoAdmin });
  const rutasPublicas = crearRutasPublicas({
    o, inst, datos, sesiones, activos, hashes, roles, ejecutor, coste: bucle.coste, runtime, fichaViva, fichaPublica, avataresMundo, cerebroEstado,
    born, refHash, version, semver, motor, pase: cfgPase.pase, medidasAbiertas: aj.metricasAbiertas, metrics, json, ajenoAlEspejo: conexiones.ajenoAlEspejo,
  });
  const http: Server = createServer((req: IncomingMessage, res: ServerResponse) => {
    if (stopped) { res.writeHead(503, { connection: "close" }); res.end(); return; }
    if (idioma !== "es") { // what the server itself says in an answer goes in the world's language
      const end = res.end.bind(res) as (...a: unknown[]) => ServerResponse;
      res.end = ((cuerpo?: unknown, ...resto: unknown[]) => end(typeof cuerpo === "string" ? jsonEnVoz(cuerpo, voz, res.statusCode, (req.url ?? "/").split("?")[0]) : cuerpo, ...resto)) as typeof res.end;
    }
    const [path, qs = ""] = (req.url ?? "/").split("?");
    const method = req.method ?? "GET";
    if (rutasPublicas(method, path, req, res)) return; // health, status, the pages for AIs, the measures and the manifest (rutas-publicas.ts)
    if (method === "HEAD" && path.endsWith(".trazo")) { const t = /^\/a\/([0-9a-f]{64})\.trazo$/.exec(path); if (t) subidas.tocarTrazo(t[1]); } // J18b: a page about to place this stroke
    if ((method === "GET" || method === "HEAD") && path.startsWith("/a/") && activos.servir(path, res, method === "HEAD", req.headers.range, String(req.headers["accept-encoding"] ?? ""), String(req.headers.accept ?? ""), qs)) return; // H1: files by their sha256; ?px=N a picture's copy for that size
    if ((method === "PUT" || method === "OPTIONS") && path.startsWith("/a/")) return subidas.atender(method, path, req, res); // H9: uploads
    if (vozQA.atender(method, path, req, res)) return; // QA: a piece of the tester's voice (QA mode only)
    if (clipsQA.atender(method, path, req, res)) return; // QA: a Graboso clip of the tester (QA mode only)
    if (finQA.atender(method, path, req, res)) return; // QA: the tester ends the session (QA mode only)
    if (guionQA.atender(method, path, req, res)) return; // QA: the world's tests, for the page's card (QA mode only)
    if (agentesHttp.atender(method, path, req, res)) return; // ADR-080: numinia.com's panel manages the outside agents (pass-authenticated)
    if (habitantesHttp.atender(method, path, req, res)) return; // the panel manages this world's own AI inhabitants (pass-authenticated)
    if (appsHttp.atender(method, path, req, res)) return; // M20: an admin edits/reloads an app's script (pass or administration code)
    if (method === "GET" && /^\/apps\/?$/.test(path)) return json(res, 200, listaDeApps(apps, ejecutor.estado(), voz)); // M19: what the world's apps are (properties, events, card, files); read-only, no disk paths
    if (o.embed?.atender(method, path, req, res)) return; // M7: the embed bridge's route (only when the world turned embed mode on)
    if (funcionesHttp.atender(method, path, req, res)) return; // e1: the panel switches the world's functions (normas, dardos, pesca) (pass-authenticated)
    if (copia.atender(method, path, req, res)) return; // the world as a zip
    if (pagina?.servir(method, path, req, res)) return; // C1: the page (index.html, assets/) when the engine serves it
    if (method !== "GET" && method !== "POST") return json(res, 405, { error: "solo GET o POST" });
    // everything else may be a game feature's route (e.g. the page a QR opens)
    const answer = (body: string) => {
      const r = inst.features.http(method, path, Object.fromEntries(new URLSearchParams(qs)), body);
      if (r) return reply(res, r);
      json(res, 404, { error: `no existe ${method} ${path}`, hay: ["/health", "/status", "/metrics", "/metrics.prom", "/sesiones", "/agentes", "/habitantes", "/funciones", "/apps", "/manifiesto.json", "/leeme-ia", "/llms.txt", ...(o.qa === true ? ["POST /qa/clip (modo QA)", "POST /qa/voz (modo QA)", "POST /qa/terminar (modo QA)"] : []), ...inst.features.routes(), "WebSocket en cualquier ruta (/ws)"] });
    };
    if (method === "GET") return answer("");
    let body = "", size = 0;
    req.setEncoding("utf8");
    req.on("data", (chunk: string) => {
      size += Buffer.byteLength(chunk);
      if (size <= MAX_BODY) body += chunk;
      else if (size > 64 * MAX_BODY) req.destroy(); // someone streaming without end: cut, no answer
    });
    req.on("end", () => (size > MAX_BODY ? json(res, 413, { error: `cuerpo de más de ${MAX_BODY} bytes` }) : answer(body)));
  });

  const wss = conexiones.abrir(http, sesiones, aforo);
  conexiones.vigilar({ presentarseMs: o.presentarseMs ?? PRESENTARSE_MS, inactivoMin: aj.inactivoMin });
  bucle.periodicos(o.sampleMs ?? SAMPLE_MS, metrics);
  let stopped = false; // a kept-alive connection gets no more answers while the world stops
  const lifecycle = serverLifecycle({
    http, wss, graceMs: CIERRE_HTTP_MS,
    stopProducers() {
      stopped = true;
      inst.guardarSitios(); // Persist positions before disconnecting players.
      bucle.parar(); conexiones.pararVigias();
      fuenteCondiciones.parar(); runtime.close(); ejecutor.parar();
    },
    async flush() {
      await Promise.all([sesiones.vaciar(), datos?.flush(), datos?.quieto(), subidas.forzar(), o.libro?.forzar?.()]);
    },
    async confirm() {
      if (datos && !datos.salud().ok) await datos.sondear();
      return datos?.salud().ok ?? true;
    },
    stopOptimizer: () => optimizar.parar(),
    pendingUpload: () => copia.pendingUpload(),
  });

  return Promise.all([primeraFuente, scriptsListos]).then(() => new Promise<RunningServer>((ok, ko) => {
    // The WebSocket server forwards HTTP bind errors before HTTP's own listeners run.
    wss.once("error", ko);
    http.listen(o.port, o.host, () => {
      wss.off("error", ko);
      const addr = http.address();
      const port = typeof addr === "object" && addr ? addr.port : o.port;
      bucle.arrancar();
      log(`[instancia] ws://${o.host}:${port} · 20 Hz · huella de referencia ${hex(refHash)} (${REFERENCE.ticks} ticks, ${refMs} ms) · /health /metrics /sesiones · versión ${version}`);
      if (sesiones.dir) log(`[sesiones] cómo entra cada jugador: ${sesiones.dir}/sesiones-<día UTC>.jsonl (${KEEP_DAYS} días; npm run sesiones)`);
      ok({
        port, inst, sesiones, datos, fingerprint: hex(refHash), metrics, optimizar, apps: ejecutor,
        guardado: lifecycle.saved,
        close: lifecycle.close,
      });
    });
  })).catch(async (error) => {
    // A failed bind must not leave the sampler writing after the lease is released.
    await lifecycle.close();
    throw error;
  });
}
