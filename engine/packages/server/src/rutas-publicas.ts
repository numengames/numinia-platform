// The server's public read-only routes: health, status, the world's pages for AIs, its measures and its manifest.
import type { IncomingMessage, ServerResponse } from "node:http";
import { basename } from "node:path";
import { hex } from "../../core/src/index.ts";
import type { Instance } from "../../instance/src/index.ts";
import type { Activos } from "./activos.ts";
import type { EjecutorApps } from "./apps-ejecutar.ts";
import type { avataresDelMundo } from "./avatares-mundo.ts";
import type { FileStorage } from "./datos.ts";
import { origenAdmitido } from "./embed-espejo.ts";
import type { crearFichaViva } from "./ficha-viva.ts";
import { leerLeemeIA } from "./leeme-ia.ts";
import { textoLlms } from "./llms-mundo.ts";
import { construirManifiesto, type CacheHashes, type Cosa } from "./manifiesto.ts";
import { OPENMETRICS, PROM_TEXT, quiereOpenMetrics, toPrometheus, type CosteTick, type Metrics } from "./metrics.ts";
import type { ConfigPase } from "./pase.ts";
import type { crearRoles } from "./roles-mundo.ts";
import type { Runtime } from "./runtime.ts";
import { esMedida, NEGADA, peticionLocal } from "./rutas.ts";
import type { ServerOptions } from "./server.ts";
import type { Sesiones } from "./sesiones.ts";
import type { Motor } from "./version.ts";

export type ContextoRutasPublicas = {
  o: ServerOptions; // read on each request (espejo, embed)
  inst: Instance;
  datos: FileStorage | null;
  sesiones: Sesiones;
  activos: Activos;
  hashes: CacheHashes;
  roles: Pick<ReturnType<typeof crearRoles>, "organizacionDeAgente" | "pases">;
  ejecutor: EjecutorApps;
  coste: CosteTick;
  runtime: Runtime;
  fichaViva: ReturnType<typeof crearFichaViva>;
  fichaPublica: () => object;
  avataresMundo: ReturnType<typeof avataresDelMundo>;
  cerebroEstado: { pensar: boolean; modelo: string };
  born: number; // performance.now() at start
  refHash: number;
  version: string;
  semver: string | null | undefined;
  motor: Motor;
  pase: ConfigPase | null;
  medidasAbiertas: boolean | undefined;
  metrics: () => Metrics;
  json: (res: ServerResponse, code: number, body: unknown) => void;
  ajenoAlEspejo: (req: IncomingMessage) => string | null;
};

const hecho = (_respuesta: unknown): true => true;

/** Answers the request and says true when it is one of these routes; false = not one of them, the caller goes on. */
export function crearRutasPublicas(ctx: ContextoRutasPublicas) {
  const { o, inst, datos, sesiones, activos, hashes, roles, ejecutor, coste, runtime, fichaViva, fichaPublica, avataresMundo, cerebroEstado } = ctx;
  const { born, refHash, version, semver, motor, pase, medidasAbiertas, metrics, json, ajenoAlEspejo } = ctx;
  return (method: string, path: string, req: IncomingMessage, res: ServerResponse): boolean => {
    if (!medidasAbiertas && esMedida(path) && !peticionLocal(req)) return hecho(json(res, 403, NEGADA));
    if (method === "GET" && path === "/health") {
      const personas = inst.conns.filter((c) => !c.who?.id.startsWith("ia-") && !c.enlace).length, total = inst.conns.length; // a darts visit from another world (enlace) is not a person here
      return hecho(json(res, 200, { ok: true, version, huella: hex(refHash), conectados: total, personas, agentes: total - personas, ...(datos ? { guardado: { ok: datos.salud().ok } } : {}) }));
    }
    // C4: what the Worlds room of numinia.com reads (no people's names, no positions); people only, not the AI inhabitants;
    // with a ficha (ADR-074) also the world's own name, description and cover (/a/<sha256>.<ext>)
    // STD personas/agentes (17-10): `conectados` stays people-only (numinia.com's room reads it as the room's
    // size); `agentes` and `total` are new. `agentesDe` says whose each agent is: a world inhabitant (habitante, P4,
    // never anyone's but the world's own) or one of numinia.com's organizations (ADR-080, a signed pass), by org id.
    if (method === "GET" && path === "/status") {
      const ajeno = ajenoAlEspejo(req);
      if (ajeno) { res.writeHead(403, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }); return hecho(res.end(JSON.stringify({ error: ajeno }))); } // no CORS header: the page cannot read even this
      const espacioBaseActivo = () => { for (const [k, v] of inst.features.allState()) if (k === "espacio-base:mundo") return (v as { activa?: boolean }).activa !== false; return false; };
      const agentesConectados = inst.conns.filter((c) => c.who?.id.startsWith("ia-"));
      const visitas = inst.visitasDeEnlace().length; // dardos enlazados: pages of other worlds playing the darts; not people walking this world
      const personas = inst.conns.length - agentesConectados.length - visitas;
      const agentesDe: { habitante: number; organizacion: Record<string, number> } = { habitante: 0, organizacion: {} };
      for (const c of agentesConectados) {
        const org = roles.organizacionDeAgente(c.who!.id);
        if (org) agentesDe.organizacion[org] = (agentesDe.organizacion[org] ?? 0) + 1; else agentesDe.habitante++;
      }
      res.writeHead(200, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...(o.embed?.activo() && !origenAdmitido(req.headers.origin, req.headers.host) ? {} : { "access-control-allow-origin": "*" }) }); // M9: embed on = no CORS for a foreign page (same-origin reads need none)
      return hecho(res.end(JSON.stringify({
        uptime: Math.floor((performance.now() - born) / 1000), qa: o.qa === true, conectados: personas, agentes: agentesConectados.length,
        total: inst.conns.length, agentesDe, commitHash: motor.commit ?? undefined, version, ...(semver ? { semver } : {}), cerebro: cerebroEstado,
        solidos: inst.solidosTotales, solidosPerdidos: inst.solidosPerdidos, // SOL1: a builder's tool can tell «these walls are not honoured» without /metrics
        ...(pase ? { mundoPase: pase.mundo, pases: roles.pases() } : {}), ...fichaPublica(),
        // H4: the loading screen draws the line mesh only for a world whose espacio base is on (its state is public anyway)
        ...(espacioBaseActivo() ? { espacioBase: true } : {}),
        // t_06071dee: this world has a LEEME-IA.md for AIs (GET /leeme-ia); absent = it has none
        ...(leerLeemeIA(o.aventura ?? null).texto !== null ? { leemeIA: true } : {}),
        // dardos enlazados (E1): where a page of this world sends its AR darts (the Alchemist Tower's board unless dardos.json says otherwise); null = nowhere
        ...(o.espejo?.() ? { espejo: o.espejo() } : {}), ...(o.temaHud ? { temaHud: o.temaHud } : {}),
        ...(o.enlaceDardos !== undefined ? { dardosEnlace: o.enlaceDardos } : {}), ...(visitas ? { visitas } : {}),
        // E3: the world's own avatars (name, licence, credit): the picker of THIS world offers them; absent when it has none
        ...(avataresMundo.length ? { avatares: avataresMundo } : {}),
      })));
    }
    // t_06071dee: the world's own note for any AI that comes in (aventura/LEEME-IA.md; the MCP bridge hands it to the AI). Public, like /status.
    if (method === "GET" && path === "/leeme-ia") {
      const l = leerLeemeIA(o.aventura ?? null);
      if (l.texto === null) return hecho(json(res, 404, { error: l.problema ?? "este mundo no tiene aventura/LEEME-IA.md", pista: "el dueño la escribe en la carpeta del mundo (plantillas/taller/aventura/LEEME-IA.md es el modelo)" }));
      res.writeHead(200, { "content-type": "text/markdown; charset=utf-8", "cache-control": "no-store", "access-control-allow-origin": "*" });
      return hecho(res.end(l.texto));
    }
    // The world's page for AIs that find it (llms-mundo.ts): what it is, its LEEME-IA, how an AI comes in. Public, plain text, no secrets.
    // The place of a future per-world policy (which AIs may read, enter or train) is described in llms-mundo.ts; none is applied here yet.
    if (method === "GET" && path === "/llms.txt") {
      const f = fichaViva.ficha(), l = leerLeemeIA(o.aventura ?? null);
      res.writeHead(200, { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store", "access-control-allow-origin": "*" });
      return hecho(res.end(textoLlms({ nombre: f?.nombre, descripcion: f?.descripcion, leemeIA: l.texto, problemaLeemeIA: l.problema })));
    }
    if (method === "GET" && path === "/metrics") return hecho(json(res, 200, metrics()));
    if (method === "GET" && path === "/sesiones") return hecho(json(res, 200, { schema: "numinia-engine/sesiones@1", carpeta: sesiones.dir ? basename(sesiones.dir) : null, resumen: sesiones.resumen(), ahora: sesiones.ahora() }));
    if (method === "GET" && path === "/metrics.prom") { // B2: OpenMetrics 1.0 when the scraper asks for it, Prometheus text 0.0.4 otherwise
      const om = quiereOpenMetrics(req.headers.accept);
      res.writeHead(200, { "content-type": om ? OPENMETRICS : PROM_TEXT, "cache-control": "no-store", vary: "Accept" });
      return hecho(res.end(toPrometheus(metrics(), { coste, gc: runtime.gcHist, erroresDe: inst.features.erroresDe, guiones: ejecutor.cortes(), libro: o.libro?.contadores }, om)));
    }
    if ((method === "GET" || method === "HEAD") && path === "/manifiesto.json") { // M16: the zone's files, each with its sha256, size and class (manifiesto.ts)
      const cosas: Cosa[] = [];
      for (const [k, v] of inst.features.allState()) if (k.startsWith("objetos:") && k !== "objetos:siguiente" && v && typeof (v as Cosa).modelo === "string") cosas.push(v as Cosa);
      return hecho(void construirManifiesto("principal", cosas, activos, hashes).then((m) => {
        res.writeHead(200, { "content-type": "application/json; charset=utf-8", "access-control-allow-origin": "*", "cache-control": "no-cache" });
        res.end(method === "HEAD" ? undefined : JSON.stringify(m));
      }, (e) => json(res, 500, { error: String((e as Error)?.message ?? e) })));
    }
    return false;
  };
}
