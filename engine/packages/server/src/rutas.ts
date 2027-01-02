// rutas: the ONE list of the HTTP routes and who reaches each (A05-M11). Every install uses it: the engine refuses the
// internal measurements to the outside, the gatekeeper does the same, the installer writes its proxy lines from it
// (`node rutas.ts <port>`) and docs/extender/rutas-http.md prints its table (`node rutas.ts --doc`).
// A new route needs its row here: test/rutas-publicas.test.ts fails without it.
import type { IncomingMessage } from "node:http";
import { esLoopback } from "./enlace-espejo.ts";

/** public: no credential · pass / code / ticket: the route asks for it itself · local: this machine only, never proxied. */
export type Quien = "public" | "pass" | "code" | "ticket" | "local";
export type FilaRuta = {
  quien: Quien;
  medida?: true;              // internal measurements: MOTOR_METRICAS=abiertas opens them to other machines
  pagina?: true;              // the page: a proxy serves it from disk
  caminos: readonly string[]; // as a proxy matches them (a final * = any ending)
  pide: readonly string[];    // sample requests, for tools/deploy-check.mjs
  fila: readonly string[];    // its cells in rutas-http.md
};

const ROBOT = "/a/047f5e5fb3bb6d378bd1df16ca6137f2a596c99b3a1b5690b4020c05aaf6f319.glb";
const SOLO = "this machine only (`MOTOR_METRICAS=abiertas` opens it)";

export const RUTAS: readonly FilaRuta[] = [
  { quien: "public", caminos: ["/ws"], pide: [],
    fila: ["`GET /ws` (WebSocket)", "public (who one is comes after connecting)", "the world itself, over the engine's protocol", "what the world's roles allow", "none", "frame caps", "connections per address"] },
  { quien: "public", caminos: ["/health"], pide: ["GET /health"],
    fila: ["`GET /health`", "public", "`{ ok, version, huella, conectados, personas, agentes }`", "counts only", "none", "-", "none"] },
  { quien: "public", caminos: ["/status"], pide: ["GET /status"],
    fila: ["`GET /status`", "public", "uptime, counts, version/commit, world card (name, description, cover), `pases` counts, `leemeIA`, `espejo`...", "names the world, never people or paths", "`*` (not when embed mode is on and the origin is foreign; 403 to a foreign origin or Host when the world has a mirror and listens on loopback)", "-", "none"] },
  { quien: "local", medida: true, caminos: ["/metrics"], pide: ["GET /metrics"],
    fila: ["`GET /metrics`", SOLO, "tick, bandwidth, per-phase cost, counters (JSON)", "counts and timings, no people, no paths", "none", "-", "none"] },
  { quien: "local", medida: true, caminos: ["/metrics.prom"], pide: ["GET /metrics.prom"],
    fila: ["`GET /metrics.prom`", SOLO, "the same as Prometheus / OpenMetrics text", "same", "none", "-", "none"] },
  { quien: "local", medida: true, caminos: ["/sesiones"], pide: ["GET /sesiones"],
    fila: ["`GET /sesiones`", SOLO, "`{ schema, carpeta, resumen, ahora }`: how each connected person entered (device class, browser, XR)", "per-session device facts, no names, no IPs; `carpeta` is a folder NAME", "none", "-", "none"] },
  { quien: "public", caminos: ["/manifiesto.json"], pide: ["GET /manifiesto.json", "HEAD /manifiesto.json"],
    fila: ["`GET /manifiesto.json` (and `HEAD`)", "public", "the zone's files, each with sha256, size, class", "public file names of the world", "`*`", "-", "none"] },
  { quien: "public", caminos: ["/apps*"], pide: ["GET /apps"],
    fila: ["`GET /apps`", "public", "the world's apps: properties, events, card, files", "no script text, no disk paths", "none", "-", "none"] },
  { quien: "public", caminos: ["/leeme-ia"], pide: ["GET /leeme-ia"],
    fila: ["`GET /leeme-ia`", "public", "the world's note for AIs (`aventura/LEEME-IA.md`), or 404", "whatever the owner wrote there: public by intent", "`*`", "-", "none"] },
  { quien: "public", caminos: ["/llms.txt"], pide: ["GET /llms.txt"],
    fila: ["`GET /llms.txt`", "public", "the world's page for AIs: what it is, its note, how to come in", "same", "`*`", "-", "none"] },
  { quien: "public", caminos: ["/a/*"], pide: [`GET ${ROBOT}`, `HEAD ${ROBOT}`],
    fila: ["`GET`/`HEAD /a/<sha256>.<ext>`", "public", "the house library and uploaded files, by content hash", "only files in those folders; dotfiles, `..` and links out are refused", "`*`", "-", "none"] },
  { quien: "ticket", caminos: ["/a/*"], pide: [`PUT ${ROBOT}`],
    fila: ["`PUT /a/<sha256>.<ext>`", "guest ticket + may build", "stores an upload under its hash", "no", "`*`", "per type (`TOPES_MB`: glb/vrm 12 MB, png/jpg/webp 4, ktx2/hdr/mp3/ogg 8, mp4/webm 32, strokes 32 kB); 1 GB total; 4 uploads at once (503)", "the caps"] },
  { quien: "public", caminos: ["/a/*"], pide: [`OPTIONS ${ROBOT}`],
    fila: ["`OPTIONS /a/...`", "public", "CORS preflight", "no", "`*`", "-", "none"] },
  { quien: "pass", caminos: ["/agentes*"], pide: ["GET /agentes"],
    fila: ["`GET /agentes` · `POST /agentes` · `DELETE /agentes/<id>`", "pass", "list / add / remove the outside AI agents", "agent ids and names, no keys", "the panel's origins only (`MOTOR_PANEL_ORIGENES`; default `https://numinia.com`)", "4096 B", "the pass"] },
  { quien: "pass", caminos: ["/habitantes*"], pide: ["GET /habitantes"],
    fila: ["`GET /habitantes` · `POST /habitantes` · `DELETE /habitantes/<id>`", "pass (building rungs also need the build permission)", "the world's own AI inhabitants", "their cards, no keys", "the panel's origins only (`MOTOR_PANEL_ORIGENES`; default `https://numinia.com`)", "16384 B", "the pass"] },
  { quien: "pass", caminos: ["/funciones*"], pide: ["GET /funciones"],
    fila: ["`GET /funciones` · `POST /funciones`", "pass", "switch the world's functions on/off", "no", "the panel's origins only (`MOTOR_PANEL_ORIGENES`; default `https://numinia.com`)", "1024 B", "the pass"] },
  { quien: "pass", caminos: ["/apps*"], pide: ["GET /apps/x/main.ts"],
    fila: ["`GET /apps/<id>/main.ts` · `PUT /apps/<id>/main.ts` · `POST /apps/<id>/recargar`", "pass or admin code", "read / replace / reload an app's script (server code)", "the script's text, to an admin only", "the panel's origins only (`MOTOR_PANEL_ORIGENES`; default `https://numinia.com`)", "256 KB", "5 wrong codes in 10 min, then 429"] },
  { quien: "ticket", caminos: ["/qa/clip"], pide: ["POST /qa/clip"],
    fila: ["`POST /qa/clip`", "guest ticket, and only when the server was started in QA mode (`MOTOR_QA=1`; otherwise 404, the route does not exist)", "keeps one Graboso clip (webm/mp4) under `sesiones/clips/` and answers `{ fichero, tipo, bytes, segundos }`", "no: a file name made by the server, never a path, an IP or a name", "none (same origin)", "`qa_clip_max_mb` (64 MB, 413) · 2048 MB in all (507)", "1 at a time per address (429), 2 in all (503)"] },
  { quien: "ticket", caminos: ["/qa/voz"], pide: ["POST /qa/voz"],
    fila: ["`POST /qa/voz`", "guest ticket, and only when the server was started in QA mode (`MOTOR_QA=1`; otherwise 404, the route does not exist)", "keeps one piece (~30 s) of the tester's voice (audio webm/ogg/mp4) under `sesiones/voz/voz-<UTC start, ms>-<xxxx>.<ext>` and answers `{ fichero, tipo, bytes, inicio, segundos }`", "no: a file name made by the server, never a path, an IP or a name", "none (same origin)", "`qa_voz_trozo_max_mb` (8 MB, 413) · 1024 MB in all (507)", "1 at a time per address (429), 4 in all (503)"] },
  { quien: "ticket", caminos: ["/qa/terminar"], pide: ["POST /qa/terminar"],
    fila: ["`POST /qa/terminar`", "guest ticket, QA mode only (otherwise 404)", "marks the end of the QA session", "no", "none (same origin)", "small", "-"] },
  { quien: "public", caminos: ["/qa/pruebas"], pide: ["GET /qa/pruebas"],
    fila: ["`GET /qa/pruebas`", "public, QA mode only (otherwise 404)", "the tests the world's own adventures declare, for the page's QA card (`?idioma=en`)", "the world's own words, never people", "`*`", "-", "none"] },
  { quien: "public", caminos: ["/mundo*"], pide: ["GET /mundo"],
    fila: ["`GET /mundo`", "public", "an HTML page with the download/upload buttons; says where the admin code can be read, never the code", "the version of the engine", "none; `x-frame-options: DENY`, strict CSP", "-", "none"] },
  { quien: "code", caminos: ["/mundo*"], pide: ["GET /mundo/estado", "GET /mundo/zip"],
    fila: ["`GET /mundo/estado` · `GET /mundo/zip` · `POST /mundo/zip` (form) · `PUT /mundo/zip`", "admin code", "the world's status / download the world as a zip / replace the world", "the whole world: admin only", "none", "zip up to uploads cap + 128 MB, 20 000 entries", "10 wrong codes in 10 min, then 429; 403 when the world has no admin code"] },
  { quien: "public", caminos: ["/sonidos.json"], pide: ["GET /sonidos.json"],
    fila: ["`GET /sonidos.json`", "public", "the page's sound table (a feature's route)", "no", "`*`", "-", "none"] },
  { quien: "public", caminos: ["/mis-datos/*"], pide: ["GET /mis-datos/x"],
    fila: ["`GET /mis-datos/:token`", "public: a random address, valid for minutes, that only its person is told", "everything the world keeps about one person (JSON), asked for with `/mis-datos` in the chat", "that person's data, to whoever holds the address; 404 once it expires", "none", "-", "none"] },
  { quien: "public", caminos: ["/e/*"], pide: ["GET /e/x"],
    fila: ["`GET /e/:token`", "public: a signed token", "the page a QR opens (a feature's route)", "no; a wrong token gets a 404 page", "none", "-", "none"] },
  { quien: "public", caminos: ["/bienes/comprobar"], pide: ["POST /bienes/comprobar"],
    fila: ["`POST /bienes/comprobar`", "public", "checks a receipt and says what it is; changes nothing (a feature's route)", "no", "none", "4096 B", "none"] },
  { quien: "local", caminos: ["/espejo/embed"], pide: ["POST /espejo/embed"],
    fila: ["`POST`/`OPTIONS /espejo/embed`", "loopback + local host + allowed origin + embed credential", "the embed bridge (only when embed mode is on; otherwise the route does not exist)", "no", "the world's own origin only", "small", "bad credentials counted"] },
  { quien: "public", pagina: true, caminos: ["/", "/assets/*"], pide: [],
    fila: ["anything else", "-", "405 for methods other than GET/POST; otherwise the page (`index.html`, assets) when the engine serves it, or a 404 with `hay`", "no", "-", "4096 B (`MAX_BODY`) for POST bodies, cut at 64x", "none"] },
];

export const casa = (camino: string, path: string): boolean => (camino.endsWith("*") ? path.startsWith(camino.slice(0, -1)) : path === camino);
export const esMedida = (path: string): boolean => RUTAS.some((r) => r.medida && r.caminos.includes(path));

const REENVIO = ["x-forwarded-for", "x-forwarded-host", "x-forwarded-proto", "forwarded", "x-real-ip", "via"];
/** From this machine and not through a proxy: loopback socket, no forwarding header, and asked for by a local name. */
export function peticionLocal(req: Pick<IncomingMessage, "socket" | "headers">): boolean {
  if (!esLoopback(req.socket.remoteAddress) || REENVIO.some((h) => req.headers[h] !== undefined)) return false;
  return /^(localhost|\[::1\]|127(\.\d{1,3}){3})(:\d{1,5})?$/i.test(req.headers.host ?? "");
}
export const NEGADA = { error: "solo desde la propia máquina / this machine only", pista: "ssh -L, o MOTOR_METRICAS=abiertas en el servidor / or set MOTOR_METRICAS=abiertas" };

/** The paths a reverse proxy passes to the engine. */
export const caminosProxy = (): string[] => [...new Set(RUTAS.filter((r) => r.quien !== "local" && !r.pagina).flatMap((r) => r.caminos))];
export const rutasCaddy = (puerto: number | string): string => caminosProxy().map((c) => `\thandle ${c} {\n\t\treverse_proxy 127.0.0.1:${puerto}\n\t}`).join("\n");
export const tablaDoc = (): string => [
  "| Method + path | Auth | Returns | Can it leak? | CORS | Body cap | Rate limit |", "|---|---|---|---|---|---|---|",
  ...RUTAS.map((r) => `| ${r.fila.join(" | ")} |`),
].join("\n");

if (import.meta.main) process.stdout.write((process.argv[2] === "--doc" ? tablaDoc() : rutasCaddy(Number(process.argv[2] ?? 8790))) + "\n");
