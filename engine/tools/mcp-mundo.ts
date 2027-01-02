// mcp-mundo (ADR-080): the bridge an outside agent (any MCP client) runs next to itself to be inside one
// world. MCP over stdio (newline-delimited JSON-RPC on stdin/stdout; logs on stderr only). No npm dependency.
//   MUNDO_URL=ws://127.0.0.1:8790 AGENTE_ID=hermes-pablo AGENTE_CLAVE=~/.numinia/agentes/hermes-pablo.clave node tools/mcp-mundo.ts
//   (or --url, --id, --clave). The key file comes from `node tools/agente.ts nuevo <id>`; the world must list its public
//   key (an owner types the /agente añadir line in the world's chat). How to add it to an agent: packages/agent/README.md.
//   ORGANIZATION MODE (an AI of a numinia.com organization; ia-organizacion): add NUMINIA_URL=https://numinia.com AGENTE_ORG=<org id>
//   (and AGENTE_MUNDO=<the world's id in numinia.com> if numinia.com does not serve a world at MUNDO_URL, or it is private and you use a key). AGENTE_ID is then the agent's id in the
//   organization and AGENTE_CLAVE its private key; no /agente añadir is needed: numinia.com hands it a pass every ~8 minutes
//   (POST /api/agents/pass), and if the AI is switched off there the bridge says so on stderr and leaves the world.
//   TOKEN WAY (easiest; the panel «Agentes» shows the token once): AGENTE_TOKEN=ntk_… (or --token) instead of AGENTE_CLAVE; the bridge
//   then asks for the pass with `Authorization: Bearer <token>` and never prints it. Both set = error. A 401 = token wrong or
//   renewed: the bridge says so on stderr and stops (final).
//   CARD ANSWERS (optional): AGENTE_TARJETA=<agents/<id>/OPERATOR.md, or the folder of agent cards> (or --tarjeta). A person typing `/<id> hello` in the world
//   chat is answered with one line from that card while the agent's brain is not listening (read-only; no model). Any agent with a card, any world.
//   VOICE (optional, IA2): AGENTE_VOZ_CMD="<command>" (or --voz-cmd "<command>") gives the AI a real voice: the tool `hablar` writes the line in the chat
//   (as `decir` does) AND says it so that people within 30 m hear it. The command is YOUR text-to-speech program: it is run through the shell,
//   reads the plain text on stdin and writes on stdout raw s16le PCM at 16 kHz mono, or a WAV (16-bit or float32; 8 kHz or a multiple of 16 kHz is
//   converted; any other rate is refused with a message). Example:  --voz-cmd "my-tts --raw --rate 16000" (any program you installed; none is shipped). Without it `hablar` still works as `decir` and says it has no voice. At most 20 s per call, 30 s for the command.
//   EAR (optional, consola): AGENTE_OIDO_CMD="<command>" (or --oido-cmd "<command>") gives the AI the means to HEAR a person's recorded clip (voice to text, on
//   YOUR machine: no audio leaves it). The command is YOUR speech-to-text program: run through the shell, it reads the clip on stdin as raw s16le PCM at
//   16 kHz mono (never in the command line) and writes the text on stdout. At most 30 s for the command. Example:  --oido-cmd "python3 tools/oido-whisper.py"
//   (needs faster-whisper; recipe in docs/extender/oido-de-una-ia.md). The audio is kept in memory only until the command answers; neither the audio nor the text is logged.
//   MODEL NAME (optional): AGENTE_MODELO="<name>" (or --modelo "<name>") tells the world which model this AI's brain runs on, as its program shows it
//    The world cleans it (one line, ≤ 48 bytes) and shows it on the console of the AI's bubble; without it the console shows the model's size class.
//   MOTOR_BIBLIOTECA = what it may place (default: this engine's features/objetos/biblioteca.json).
//   --herramientas prints {motor, herramientas} and leaves. The same launcher as ONE file that needs no clone: tools/numinia-mundo.ts (A10-M7).
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { clavePrivada, firmarBillete } from "../packages/agent/src/llave.ts";
import { ServidorMcp } from "../packages/agent/src/mcp.ts";
import "../packages/agent/src/textos-node.ts"; // A07-M8A
import "../packages/agent/src/castellano.ts"; // A07-M8B
import { ponerIdioma } from "../packages/agent/src/fuente.ts";
import { leerDelMundo } from "../packages/agent/src/leer-mundo.ts";
import { INSTRUCCIONES, PuenteMundo } from "../packages/agent/src/mcp-mundo.ts";
import { herramientasVerbos, INSTRUCCIONES_VERBOS } from "../packages/agent/src/verbos-mcp.ts";
import { herramientasContenido, INSTRUCCIONES_CONTENIDO } from "../packages/agent/src/contenido-mcp.ts";
import { herramientasVer, INSTRUCCIONES_VER } from "../packages/agent/src/ver-mcp.ts";
import { herramientaProponer, INSTRUCCIONES_PROPONER } from "../packages/agent/src/proponer-mcp.ts";
import { FORMA_TOKEN, pedirPaseToken } from "../packages/agent/src/pase-org.ts";
import { pedirPaseHttp } from "../packages/agent/src/pase-org-clave.ts";
import { vozDeComando } from "../packages/agent/src/voz-cmd.ts";
import { oidoDeComando } from "./oido-cmd.ts";
import type { Modelo3D } from "../packages/agent/src/obra.ts";
import type { PuertaMundo } from "../packages/agent/src/mcp-mundo.ts";
import { AJUSTES, COMPROBADOR, ORDEN_CLAVE, recurso, version } from "./recursos-puente.ts";

const args = process.argv.slice(2);
const opcion = (k: string): string | undefined => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : undefined; };
const log = (l: string) => process.stderr.write(`${l}\n`); // stdout is the protocol's: nothing else is ever written there
// A10-M3: the public schema of a world file, as the AI that is going to write one needs it
const contenido = herramientasContenido({ esquema: (f) => recurso(`schemas/${f}@1.schema.json`) });
// A11-M8: suggest a change as a diff. `--aventura <folder>` is the grant to read that adventure folder (without it, only new files)
const proponer = herramientaProponer({ comprobador: COMPROBADOR, carpeta: opcion("--aventura") ?? null });
// A10-M2: `ver` draws what `mirar` answers (`puente` exists by the time a tool is called)
const mas = (p: PuertaMundo) => [...herramientasVerbos(p), ...contenido(p), ...herramientasVer(() => puente.herramientas().find((h) => h.name === "mirar")!), proponer];
if (args.includes("--herramientas")) { // which engine and which tools, for whoever keeps a copy: no key, no world
  const p = new PuenteMundo({ url: "ws://127.0.0.1/ws", id: "lista", mas, firmar: () => "" });
  process.stdout.write(`${JSON.stringify({ motor: version(), herramientas: p.herramientas().map((h) => h.name) })}\n`);
  process.exit(0);
}
const url = opcion("--url") ?? process.env.MUNDO_URL ?? "";
const id = opcion("--id") ?? process.env.AGENTE_ID ?? "";
const ruta = (opcion("--clave") ?? process.env.AGENTE_CLAVE ?? "").replace(/^~(?=\/)/, homedir());
const token = opcion("--token") ?? process.env.AGENTE_TOKEN ?? ""; // a secret: never logged, never in an error text
const numiniaUrl = opcion("--numinia") ?? process.env.NUMINIA_URL ?? "", org = opcion("--org") ?? process.env.AGENTE_ORG ?? "", mundoId = opcion("--mundo") ?? process.env.AGENTE_MUNDO ?? "";
if ((numiniaUrl !== "") !== (org !== "")) { log("[puente] el modo organización necesita las dos cosas: NUMINIA_URL (https://numinia.com) y AGENTE_ORG (el id de la organización)"); process.exit(2); }
if (numiniaUrl && !/^https?:\/\//.test(numiniaUrl)) { log("[puente] NUMINIA_URL debe empezar por https:// (o http:// en pruebas)"); process.exit(2); }
if (token && ruta) { log("[puente] AGENTE_TOKEN y AGENTE_CLAVE a la vez: elige una sola forma de entrar (el token, lo más fácil, o la clave)"); process.exit(2); }
if (token && !numiniaUrl) { log("[puente] AGENTE_TOKEN solo vale para la IA de una organización: faltan NUMINIA_URL y AGENTE_ORG"); process.exit(2); }
if (token && !FORMA_TOKEN.test(token)) { log("[puente] AGENTE_TOKEN no tiene la forma de un token de acceso (ntk_ y 43 caracteres); cópialo entero del panel «Agentes» de numinia.com"); process.exit(2); }
if (args.includes("--token")) log("[puente] --token deja el token a la vista en la lista de procesos: usa AGENTE_TOKEN · --token shows the token in the process list: use AGENTE_TOKEN");
const faltan = [
  ...(url ? [] : ["MUNDO_URL: la dirección del mundo, wss://su-dominio/ws · the world's address, wss://its-domain/ws"]),
  ...(id ? [] : ["AGENTE_ID: el id de la IA, el mismo que conoce el mundo o la organización · the AI's id, as the world or the organization knows it"]),
  ...(ruta || token ? [] : [`AGENTE_CLAVE: la RUTA del fichero de la clave privada (la hace «${ORDEN_CLAVE} nuevo <id>»), o AGENTE_TOKEN en una organización · the PATH of the private key file (made by "${ORDEN_CLAVE} nuevo <id>"), or AGENTE_TOKEN in an organization`]),
];
if (faltan.length) {
  for (const f of faltan) log(`[puente] falta · missing ${f}`);
  log(`[puente] ponlo en ${AJUSTES ? `${AJUSTES}, junto a este programa (una línea NOMBRE=valor), o en ` : ""}el entorno del puente; una clave, nunca en la orden · set it in ${AJUSTES ? `${AJUSTES}, next to this program (one NAME=value per line), or in ` : ""}the bridge's environment; a key, never in the command`);
  process.exit(2);
}

let privada: ReturnType<typeof clavePrivada> | undefined;
if (!token) try { privada = clavePrivada(readFileSync(ruta, "utf8")); } catch (e) { // what AGENTE_CLAVE says is never repeated: somebody may have pasted the key itself there
  log(`[puente] no puedo leer la clave: AGENTE_CLAVE tiene que ser la RUTA de un fichero de clave privada · cannot read the key: it must be the PATH of a private key file (${(e as NodeJS.ErrnoException).code ?? "not a key"}). La hace · made by: ${ORDEN_CLAVE} nuevo ${id}`); process.exit(2);
}
let biblioteca: Modelo3D[] = [];
try {
  const f = process.env.MOTOR_BIBLIOTECA;
  const b = JSON.parse((f === undefined ? recurso("features/objetos/biblioteca.json") : readFileSync(f, "utf8")) ?? "") as { modelos?: Modelo3D[] };
  biblioteca = (b.modelos ?? []).filter((m) => /^[a-z0-9-]{1,32}$/.test(m.id) && /^[0-9a-f]{64}$/.test(m.modelo)).map(({ id, nombre, modelo }) => ({ id, nombre, modelo }));
} catch { log("[puente] sin biblioteca de modelos: puedo hablar y moverme, no colocar"); }

// The agent's card (read-only answers to «/<agent> <text>» while its brain is not listening): AGENTE_TARJETA = the card's file, or the archive's
// folder (<dir>/agents/<id>/OPERATOR.md or <dir>/<id>/OPERATOR.md). Read again at every call, so an edited card answers at once; unreadable = silent.
const tarjetaRuta = (opcion("--tarjeta") ?? process.env.AGENTE_TARJETA ?? "").replace(/^~(?=\/)/, homedir());
const tarjeta = tarjetaRuta ? (): string | null => {
  const candidatas = /\.md$/i.test(tarjetaRuta) ? [tarjetaRuta] : [join(tarjetaRuta, "agents", id, "OPERATOR.md"), join(tarjetaRuta, id, "OPERATOR.md")];
  for (const f of candidatas) { try { return readFileSync(f, "utf8"); } catch { /* next */ } }
  return null;
} : undefined;

const modelo = (opcion("--modelo") ?? process.env.AGENTE_MODELO ?? "").trim();
const vozCmd = (opcion("--voz-cmd") ?? process.env.AGENTE_VOZ_CMD ?? "").trim();
const oidoPorFlag = args.includes("--oido-cmd"), oidoCmd = (opcion("--oido-cmd") ?? process.env.AGENTE_OIDO_CMD ?? "").trim();
if (oidoPorFlag && (!oidoCmd || oidoCmd.startsWith("--"))) { log('[puente] --oido-cmd necesita el comando entre comillas, p. ej. --oido-cmd "python3 tools/oido-whisper.py" (lee el clip por stdin y escribe el texto por stdout)'); process.exit(2); }

let puente: PuenteMundo;
try { puente = new PuenteMundo({ url, id, mas, ...(vozCmd ? { voz: vozDeComando(vozCmd) } : {}), ...(oidoCmd ? { oido: oidoDeComando(oidoCmd) } : {}), ...(modelo ? { modelo } : {}), ...(tarjeta ? { tarjeta } : {}), ...(privada ? { firmar: (b) => firmarBillete({ ...b, privada: privada! }) } : {}), biblioteca, log, ...(numiniaUrl ? { pedirPase: token ? pedirPaseToken({ numiniaUrl, org, agente: id, token }) : pedirPaseHttp({ numiniaUrl, org, agente: id, privada: privada! }), ...(mundoId ? { mundo: mundoId } : {}) } : {}) }); } catch (e) { log(`[puente] ${(e as Error).message}`); process.exit(2); }
const mcp = new ServidorMcp({ nombre: "numinia-mundo", version: version(), herramientas: () => puente.herramientas(), recursos: () => puente.recursos(), recetas: () => puente.recetas(), instrucciones: `${INSTRUCCIONES} ${INSTRUCCIONES_VERBOS} ${INSTRUCCIONES_CONTENIDO} ${INSTRUCCIONES_VER} ${INSTRUCCIONES_PROPONER}`, log });
// the tools are listed before the world has let us in: its language comes from /status (none said = English)
try { ponerIdioma((JSON.parse((await leerDelMundo(url, "/status", 3000)).texto) as { idioma?: string }).idioma); } catch { /* no world yet: the catalog will say */ }
mcp.escuchar(process.stdin, process.stdout);
puente.arrancar();
log(`[puente] «${id}» → ${url} · ${biblioteca.length} modelos para colocar · MCP por stdio${vozCmd ? " · con voz (--voz-cmd)" : ""}${oidoCmd ? ` · con oído (${oidoPorFlag ? "--oido-cmd" : "AGENTE_OIDO_CMD"})` : ""}${modelo ? " · modelo declarado (--modelo)" : ""}${numiniaUrl ? ` · IA de la organización «${org}» (pases de ${numiniaUrl}, con ${token ? "token" : "clave"})` : ""}`);
process.stdin.on("end", () => { puente.parar(); process.exit(0); }); // the agent closed us: leave the world
for (const sig of ["SIGTERM", "SIGINT"] as const) process.once(sig, () => { puente.parar(); process.exit(0); });
