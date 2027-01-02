// server entry point. Run: node packages/server/src/main.ts   (PORT=8790 HOST=127.0.0.1 by default)
// One port: WebSocket (any path; Caddy passes /ws) · GET /health /status · GET /metrics · /mundo · the features'
// routes · the page itself when WWW_DIR is set (the container image does; a bare install leaves it to Caddy).
// Composition root: one of the few files allowed to import features/ (tools/layers.json, "_composition").
//
// C2 — the world folder: MOTOR_MUNDO=<folder> (the image: /mundo; the installer: /var/lib/numinia-motor; tools/plaza.sh:
// .run) holds the whole world — datos/, aventura/ (seeded once from aventuras/ejemplo), entorno/, sesiones/, mundo.json.
// M19: apps/ holds the world's apps (one folder each: app.json, main.ts, assets/; APPS_DIR overrides, APPS_DIR= for none).
// The old variables still win when set (DATOS_DIR, ACTIVOS_DIR, SESIONES_DIR, AVENTURA_DIR, MUNDO_DIR = the folder of
// entorno.json/elementos.json). Without MOTOR_MUNDO: .run/datos, informes/sesiones, aventuras/ejemplo, as before.
// C3 — keys: MOTOR_SECRET or JWT_SECRET; MOTOR_ADMIN or ADMIN_CODE (the fleet's key file); else, with a world folder,
// made once into <mundo>/claves.env (600). Never printed.
// ADR-080 — outside agents (aventura/agentes/, agente@1) sign the world's name: MOTOR_DOMINIO=<public host>[,<other>]
// (e.g. motor.ejemplo.com); unset = the host each connection asks for (fine on a PC).
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { recuperarCambio } from "./mundo-zip.ts";
import { startServer } from "./server.ts";
import { libroDeEntorno } from "./eventos.ts";
import funciones from "../../../features/servidor.ts";
import { lineasDeFormato } from "../../../features/formatos.ts";
import { aparicionDelMundo, conMundo, enlaceDardosDelMundo, movimientoDelMundo, sueloDelMundo, temaDelMundo, vueloDelMundo } from "../../../features/mundo.ts";
import { entornoEnIdioma } from "./entorno-idioma.ts";
import { idiomaDelMundo } from "./idiomas.ts";
import { carpetaMundo, claveDeEnlace, claves, EJEMPLO, esMundoNuevo, escribirManifiesto, manifiestoFuturo, sembrar, sembrarIdioma } from "./mundo-carpeta.ts";
import { leerArranque, leerRutas } from "./ajustes-servidor.ts";
import { infoMotor } from "./version.ts";
import { crearDormir } from "./dormir.ts"; // H2: sleep when empty
import { pensadorDeCable } from "./cable-ia.ts";
import { crearPedir } from "./pedir-fuera.ts";
import { crearWeb } from "../../../features/web/server.ts";
import { abrirEnlace } from "./enlace-espejo.ts";
import { crearEmbedHttp, verificarCredencial } from "./embed-espejo.ts";
import type { ParteConEspejo } from "../../../features/espejo/server.ts";
import { vistaPublica } from "../../../features/espejo/esquema.ts";

const env = process.env;
const log = (l: string) => console.log(l);
// Every setting that does not depend on the world folder, checked before the world is touched (ajustes-servidor.ts).
const arranque = leerArranque(env);
if (!arranque.ok) { console.error(`[${arranque.zona}] no arranco: ${arranque.error}`); process.exit(1); }
const { opciones, plantilla, idiomaNuevo, vacioMin } = arranque;
const c = arranque.carpetaMundo ? carpetaMundo(arranque.carpetaMundo) : null;
const { datos, entorno, aventura, sesiones, subidas, apps } = leerRutas(env, c);
// A cut in the middle of a world upload: finish it BEFORE anything reads (or seeds) the world.
try { await recuperarCambio(c ? c.raiz : dirname(resolve(datos)), log); }
catch (e) { console.error(`[mundo] no arranco: ${(e as Error).message}`); process.exit(1); }
if (c) {
  const futuro = manifiestoFuturo(c); // before anything is seeded or written
  if (futuro) { console.error(`[mundo] no arranco: ${futuro}`); process.exit(1); }
  const nuevo = esMundoNuevo(c);
  sembrar(c, log, EJEMPLO, plantilla.ruta, plantilla.nombre);
  if (nuevo && idiomaNuevo) sembrarIdioma(c, idiomaNuevo, log);
  escribirManifiesto(c, infoMotor());
  log(`[mundo] carpeta del mundo: ${c.raiz} (datos/, aventura/, entorno/, sesiones/)`);
}
const k = claves(env, c, log);
const libro = libroDeEntorno(env, datos, log); // MIS-248: the book of world facts, off unless MOTOR_EVENTOS=si (the pieces that write to it come in the next cards)
// the world's entorno/ folder (entorno.json, elementos.json; H4), read and saved in the world's language (R-1: aventura/idiomas/<lang>.entorno.<file>)
const mundoEntorno = entorno ? entornoEnIdioma(entorno, aventura, log) : null, leerEntorno = mundoEntorno?.leer ?? null;

const idiomaMundo = idiomaDelMundo(aventura); // ficha.json `idioma` (English when absent): the lock and the counters speak it

// AC3-M1: what the server asks of an address written by somebody else goes to public addresses only (MOTOR_PEDIR_LOOPBACK=1: this machine too, tests and QA)
const pedir = crearPedir({ loopback: arranque.pedirLoopback });
if (arranque.pedirLoopback) log("[seguridad] MOTOR_PEDIR_LOOPBACK=1: el servidor puede pedir páginas a esta misma máquina (solo para pruebas)");

// the features once, so the composition root can find the espejo's seam afterwards
const partes = arranque.sinFunciones ? [] : leerEntorno ? conMundo(funciones, leerEntorno, log, mundoEntorno?.escribir, { decir: pensadorDeCable(env, log), pedir, idioma: idiomaMundo }) : funciones.map((p) => (p.feature.id === "web" ? crearWeb({ pedir }) : p));

// A07-M2: said once at start — a file name, `schema` or key of entorno/ that nobody reads (it warns, the world loads as before)
if (entorno && existsSync(entorno)) for (const l of lineasDeFormato(readdirSync(entorno), (n) => { try { return JSON.parse(readFileSync(join(entorno, n), "utf8")); } catch { return undefined; } })) log(l);

// found by id, NOT by `conEspejo`: the seam is filled when the instance starts (inside startServer), so before that it has no verbs yet
const parteEspejo = partes.find((p) => p.feature.id === "espejo") as ParteConEspejo | undefined; // the espejo's seam — also what /status tells the page
let claveEmbed = ""; // M7: the link key, once known (embed mode needs it to check credentials; no key = no embed)
// Recheck live visitors, linked games and remote sources before closing. Residents alone do not keep a world awake.
let dormir: ReturnType<typeof crearDormir> | null = null;
let enlaceEspejo: Awaited<ReturnType<typeof abrirEnlace>> | null = null;
let srv: Awaited<ReturnType<typeof startServer>> | null = null;
const ocupados = (): number => {
  if (!srv) return 1; // still starting: not empty
  const personas = srv.inst.conns.filter((k) => !k.who?.id.startsWith("ia-")).length + srv.inst.enPuerta;
  return personas + (enlaceEspejo?.conectado() ? 1 : 0);
};

const embed = parteEspejo ? crearEmbedHttp({ enlace: parteEspejo.enlace, clave: () => claveEmbed, activo: () => !!claveEmbed && parteEspejo.enlace.config?.()?.embed.activa === true, log: (l) => console.log(l) }) : undefined;
srv = await startServer({
  cambioOcupacion: vacioMin || process.send ? () => dormir?.cambio() : undefined,
  ...(embed ? { embed: { atender: embed.atender, activo: () => !!claveEmbed && parteEspejo?.enlace.config?.()?.embed.activa === true } } : {}),
  espejo: () => { const cfg = parteEspejo?.enlace.config?.() ?? null; return cfg ? vistaPublica(cfg) : null; },
  ...opciones, // everything read straight from a variable (ajustes-servidor.ts)
  // SIN_FUNCIONES=1: the bare engine · the world's own environment and elements (entorno.json, elementos.json; H4)
  features: partes,
  aparicion: leerEntorno ? aparicionDelMundo(leerEntorno, log) : null,  // where people appear (entorno.json `aparicion`; a tower's floor)
  movimiento: leerEntorno ? movimientoDelMundo(leerEntorno, log) : null,  // the world's pace (entorno.json `movimiento`: walk, run in m/s); the page reads the same file from the environment state
  enlaceDardos: leerEntorno ? enlaceDardosDelMundo(leerEntorno, log) : undefined, // dardos enlazados (E1): where this world's AR darts go (dardos.json `enlace`); told to the page in /status
  suelo: leerEntorno ? sueloDelMundo(leerEntorno, log) : null,          // D-045: under `sueloMinimo` you come back to your last safe spot
  temaHud: leerEntorno ? temaDelMundo(leerEntorno, log) : null,            // entorno.json `tema` (black-and-white: the page's HUD); told in /status
  vuelo: leerEntorno ? vueloDelMundo(leerEntorno, log) : null,          // H2: who may fly (entorno.json `vuelo`: nadie · constructores · todos)
  sesiones,
  libro,                                                              // MIS-248: counters of the book go to /metrics.prom
  datos,                                                              // S4: what features keep across restarts
  pedir,
  subidas,
  aventura,
  apps,
  entorno, mundo: c?.raiz ?? null,
  secret: k.secreto, admin: k.admin, dondeCodigo: k.dondeCodigo,
  // /mundo: a world uploaded as a zip is swapped in, then the process leaves; under systemd (INVOCATION_ID) or in a
  // container (MOTOR_REINICIO=salir: exit 75, its restart policy — compose.yml «on-failure» — starts it again) it comes
  // back with the new world. By hand (tools/plaza.sh, npm run server) it stays stopped and the log says to restart it.
  reiniciar: () => { if (arranque.bajoServicio) process.exit(0); else if (arranque.salirAlReiniciar) process.exit(75); else console.log("[mundo] mundo cambiado y servidor parado: arráncalo otra vez para usarlo"); },
});

// the local link of the espejo. Only when the world's espejo.json is on (no file = no socket); 127.0.0.1 only, key from enlace.env.
const cfgEspejo = parteEspejo?.enlace.config() ?? null;
if (parteEspejo && cfgEspejo) {
  const clave = claveDeEnlace(env, c, log);
  if (!clave) log("[enlace] el espejo está encendido pero no hay dónde guardar la clave del enlace (use MOTOR_MUNDO o MOTOR_ENLACE_CLAVE): el enlace no se abre");
  else {
    claveEmbed = clave; parteEspejo.enlace.verificarEmbed((cred) => verificarCredencial(clave, cred));
    try { enlaceEspejo = await abrirEnlace({ enlace: parteEspejo.enlace, clave, puerto: Number(arranque.puertoEnlace || cfgEspejo.fuente.puerto), log }); }
    catch (err) { log(`[enlace] no he podido abrir el enlace: ${(err as Error).message}`); }
  }
}

// systemd, the container (docker stop) and tools/plaza.sh stop the server with SIGTERM: close every connection first
// so each session that reported gets its closing line written (T1) and the features' data is flushed, then leave;
// never wait more than 2 s (a container gets 10 s before SIGKILL). Exit 0 only when the world's data is known to be saved; 1 otherwise.
let saliendo = false;
const salir = () => {
  if (saliendo) return;
  saliendo = true;
  dormir?.parar();
  const fin = () => {
    if (srv!.guardado()) process.exit(0);
    console.error("[motor] salgo SIN confirmar que el mundo quedó guardado: revisa el disco y los permisos de la carpeta de datos / leaving WITHOUT confirming the world was saved: check the disk and the data folder's permissions");
    process.exit(1);
  };
  setTimeout(fin, 2000); // the ceiling, also when something below fails: whoever is still saving gets the rest of the time
  Promise.all([enlaceEspejo?.close(), srv!.close()]).then(fin, (e) => console.error(`[motor] fallo al cerrar / error while closing: ${String((e as Error)?.message ?? e)}`));
};
for (const sig of ["SIGTERM", "SIGINT"] as const) process.once(sig, salir);

// H2: sleep when empty. The server is listening here, so this is also the moment to tell a parent that started us with an IPC channel
// (process.send exists only then) how many are in; the parent may answer {tipo:"dormir"} and is told {tipo:"ocupado"} if someone arrived first.
// `salir` runs in the same tick that the count was read as 0, and srv.close() stops accepting at once: nobody slips in between.
// The parent going away (the channel closes) is the same as SIGTERM: a world is never left orphaned.
const tieneCanal = typeof process.send === "function";
dormir = crearDormir({
  minutos: vacioMin,
  ocupados,
  salir: () => salir(),
  log,
  ...(tieneCanal ? { enviar: (m) => { try { process.send!({ ...m, puerto: srv!.port }, undefined, undefined, () => {}); } catch { /* channel closed: the disconnect below leaves */ } } } : {}),
});
if (tieneCanal) {
  process.on("message", (m) => dormir?.mensaje(m));
  process.once("disconnect", () => { log("[motor] el canal del padre se cerró: salgo / parent channel closed: leaving"); salir(); });
}
dormir.iniciar();
if (tieneCanal && !process.connected) salir(); // parent lost during startup
// M9: MOTOR_SALIR_SI_STDIN_CIERRA=1 (a host app starts the engine with a pipe on stdin): when the pipe ends (the host died or closed it) leave the same way as on
// SIGTERM, so the engine is never orphaned. Off unless it is exactly "1": stdin is not even read then.
if (arranque.salirSiStdinCierra) {
  let yaSale = false;
  const alCerrar = () => { if (yaSale) return; yaSale = true; log("[motor] stdin cerrado: salgo (MOTOR_SALIR_SI_STDIN_CIERRA=1)"); salir(); };
  process.stdin.on("end", alCerrar).on("close", alCerrar).on("error", alCerrar).resume();
}
