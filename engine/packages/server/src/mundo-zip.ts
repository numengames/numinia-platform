// mundo-zip: the whole world in one zip — download it, upload it (live QA: «la bajada del zip o subir un zip»), and run
// it yourself (16-10: «que esté todo contenido en el mismo mundo: me lo descargo y arranco el motor en local»).
// numinia-engine/mundo@2 (C5) — at the zip's root:
//   mundo.json   esquema, motor {build, commit, imagen}, creado (UTC), ficheros [{ruta, bytes, sha256}]
//   datos/**     what the features keep (objects placed, quests, roles… S4) + datos/activos/<sha256>.<ext> (H9)
//   aventura/**  the world's own adventure (misiones/ pnj/ cosas/ habitantes/ …) · entorno/** entorno.json, elementos.json
//   apps/<id>/** only the files of the app format (app.json, main.ts, README.md, IMPORTADO.md, assets/<sha256>.<ext>,
//                por-portar/script.js): anything else in an app folder (.env, keys, notes) stays out. An app the engine would
//                not load is left out, on the way out and on the way in, and named with its reason; the folder it came from
//                is not touched. A dangerous path or a file outside the format still refuses the whole zip. A model over the
//                hard caps of presupuesto-glb gets in and is named. A zip with no apps/ leaves the world's apps in place.
//   compose.yml, arrancar.sh, LEEME.txt   to run it yourself (mundo-extras.ts; not in `ficheros`, ignored on upload)
// Never inside: sesiones/ (who came in), datos/sesion.json[l] (where each person stood), datos/subidas.jsonl (who uploaded what), claves.env, any key, the engine.
// A copy of a RUNNING world is consistent: snapshots are written .tmp + rename (datos.ts) and re-read if they change
// while being copied; journals (.jsonl) are taken up to their last complete line.
// numinia-engine/mundo@1 zips (datos/ only) are still read: the world gets the example adventure, as a new one (C2).
//
// Two modes: «copia» (default: the whole world, a backup) and «plantilla» (to share it: only the built world, nothing
// about people; the allow lists are in mundo-plantilla.ts). Asked with ?modo=plantilla (GET) or the form field `modo`.
//
//   GET  /mundo        a small page: code field, «Descargar el mundo», «Subir un zip» (with progress)
//   GET  /mundo/zip    the zip (Authorization: Bearer <code>)         — curl, scripts
//   POST /mundo/zip    the zip as a download (form field codigo=<code>) — the page's button
//   PUT  /mundo/zip    replace the world with the zip in the body (Bearer) — the page's upload, curl -T
//   GET  /mundo/estado what is in the world now (Bearer): files, MB, version, earlier copies kept
// The same rules run without a server in the image's own tools (mundo-cli.ts: copia, comprobar, importar; C6).
//
// Upload: the bytes go to a file next to the world (never memory), the zip is checked by rule (zip.ts) and against
// its own manifest, unpacked into a staging folder; only then the server stops the world, flushes, keeps the current
// datos/ aventura/ entorno/ as <name>.antes-<UTC> (the last COPIAS_ANTES), moves the new ones in and exits: systemd or
// the container's restart policy starts it again with the new world (a few seconds; everyone reconnects by themselves).
// A server without a world folder (MOTOR_MUNDO) swaps datos/ only. Who may: whoever has the administration code.
// This file is the door: mundo-exportar.ts (inventory, export), mundo-importar.ts, mundo-cambio.ts (swap, recovery),
// mundo-http.ts (CopiaMundo) and mundo-pagina.ts (the page).
import { ESQUEMA_COPIA } from "./mundo-exportar.ts";

export const ESQUEMA = ESQUEMA_COPIA;
export { appsFuera, ENTORNO_FICHERO_MAX, exportarMundo, hastaUltimaLinea, inventario, leerFuncion, TOPES } from "./mundo-exportar.ts";
export type { Fichero, Manifiesto, Modo, Origen } from "./mundo-exportar.ts";
export { ESQUEMA_1, importarMundo } from "./mundo-importar.ts";
export type { Importado } from "./mundo-importar.ts";
export { CAMBIO_NOTA, cambiarDatos, cambiarPartes, cambiosDeMundo, COPIAS_ANTES, IMPORTANDO, PARTES, recuperarCambio } from "./mundo-cambio.ts";
export { ADMIN_MIN, CopiaMundo, FALLOS_MAX, FALLOS_VENTANA_MS, RESERVA } from "./mundo-http.ts";
export type { OpcionesCopia } from "./mundo-http.ts";
