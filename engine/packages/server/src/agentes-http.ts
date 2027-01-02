// agentes-http (ADR-080 + H3b): the door numinia.com's owner panel uses to manage a world's outside AI agents over HTTP.
//   GET    /agentes        -> { agentes: [{ id, nombre, rol, permisos, presente }] }   (presente = connected right now)
//   POST   /agentes        -> body { id, nombre, clave, rol? }: the same as the chat order `/agente añadir` (201)
//   DELETE /agentes/<id>   -> the same as `/agente quitar` (a connected agent is told and closed with 4003)
// Who may: whoever carries a numinia.com world pass (the same verifier as the WebSocket, `aud` = this world) that holds
// `manage-organization` or is an owner (`dueno`). No pass configured at all = the door is shut (404, fail closed).
// 401 = no/invalid pass (the verifier's Spanish `texto`), 403 = a valid pass without the permission.
// CORS: only the panel's origins (panel-origenes.ts, MOTOR_PANEL_ORIGENES) are answered; any other Origin gets no CORS header. Never `*`.
// The work itself is done by roles-mundo's `agentes` (one code path with the chat order); this file only speaks HTTP.
import type { IncomingMessage, ServerResponse } from "node:http";
import { paseDeGestion } from "./pase-http.ts";
import { demasiado, leerBearer, leerCuerpo, origenDe, preflight, respondedor } from "./puerta-http.ts";
import type { OrigenesPanel } from "./panel-origenes.ts";
import type { ConfigPase } from "./pase.ts";
import type { GestionAgentes, ResultadoAgente } from "./roles-mundo.ts";

/** The permission (numinia.com's STD-051 name) that lets a pass manage the world's agents. */
export const PERMISO_AGENTES = "manage-organization";
const CUERPO_MAX = 4096; // bytes of a POST body: an id, a name, a key and a role fit in a few hundred

export type OpcionesAgentesHttp = {
  origenesPanel: OrigenesPanel;                // the browser origins answered with CORS (panel-origenes.ts)
  pase: ConfigPase | null;                    // the world's pass settings; null = the door is disabled
  agentes: () => GestionAgentes | null;       // roles.agentes (null until the roles feature has started)
  ahora?: () => number;                       // the clock (ms); default Date.now
  log?: (line: string) => void;
};

const STATUS: Record<string, number> = { invalido: 400, conflicto: 409, "no-hay": 404, servidor: 500 };

export function crearAgentesHttp(o: OpcionesAgentesHttp) {
  const ahora = o.ahora ?? Date.now;

  const responder = respondedor(o.origenesPanel);

  /** True when the request was for this door (and has been answered). */
  const atender = (method: string, path: string, req: IncomingMessage, res: ServerResponse): boolean => {
    const m = /^\/agentes(?:\/([^/]*))?\/?$/.exec(path);
    if (!m) return false;
    const origen = origenDe(req);

    if (method === "OPTIONS") { preflight(res, o.origenesPanel, origen, "GET,POST,DELETE,OPTIONS"); return true; }
    if (!o.pase) { // fail closed: a world that checks no passes cannot tell who is asking
      responder(res, origen, 404, { error: "agentes-desactivado", texto: "Este mundo no acepta pases (falta MOTOR_PASE_CLAVE): la gestión de agentes por HTTP está desactivada." });
      return true;
    }
    let id: string | null = null;
    try { id = m[1] ? decodeURIComponent(m[1]) : null; } catch { responder(res, origen, 400, { error: "id", texto: "El id de la ruta no está bien escrito." }); return true; }
    if (!((method === "GET" || method === "POST") ? id === null : method === "DELETE" && id !== null)) {
      const hay = id === null ? "GET, POST, OPTIONS" : "DELETE, OPTIONS";
      responder(res, origen, 405, { error: "metodo", texto: `Aquí vale: ${hay}.` }, { allow: hay });
      return true;
    }

    // who is asking: the world pass, checked as the WebSocket checks it
    const token = leerBearer(req);
    if (!token) { responder(res, origen, 401, { error: "sin-pase", texto: `Falta el pase de ${o.pase.emisor}: envíalo en la cabecera Authorization: Bearer <pase>.` }, { "www-authenticate": "Bearer" }); return true; }
    const v = paseDeGestion(token, o.pase, ahora(), PERMISO_AGENTES, "Tu pase no deja gestionar los agentes de este mundo: hace falta el permiso de gestionar la organización.");
    if (!v.ok) {
      if (v.code === 401) o.log?.(`[agentes] pase rechazado en HTTP: ${v.error}`);
      responder(res, origen, v.code, { error: v.error, texto: v.texto }, v.code === 401 ? { "www-authenticate": "Bearer" } : {});
      return true;
    }
    const g = o.agentes();
    if (!g) { responder(res, origen, 503, { error: "arrancando", texto: "El mundo está arrancando; vuelve a probar en un momento." }); return true; }
    const quien = v.pase.nombre ?? v.pase.sub;

    const fin = (r: ResultadoAgente, okCode: number) => {
      if (r.ok) responder(res, origen, okCode, { ok: true, texto: r.texto, ...(r.agente ? { agente: r.agente } : {}) });
      else responder(res, origen, STATUS[r.motivo], { error: r.motivo, texto: r.texto });
    };
    if (method === "GET") { responder(res, origen, 200, { agentes: g.listar() }); return true; }
    if (method === "DELETE") { fin(g.quitar(id!), 200); return true; }

    // POST
    void leerCuerpo(req, CUERPO_MAX).then((txt) => {
      if (txt === null) return demasiado(req, res, responder, origen, `El cuerpo pasa de ${CUERPO_MAX} bytes.`);
      let b: unknown;
      try { b = JSON.parse(txt); } catch { return responder(res, origen, 400, { error: "json", texto: "El cuerpo no es JSON." }); }
      const d = b as Record<string, unknown> | null;
      const txt1 = (k: string) => typeof d?.[k] === "string" ? (d[k] as string).trim() : "";
      if (!d || typeof d !== "object" || Array.isArray(d) || !txt1("id") || !txt1("nombre") || !txt1("clave") || (d.rol !== undefined && typeof d.rol !== "string")) {
        return responder(res, origen, 400, { error: "campos", texto: "Hace falta un objeto JSON con id, nombre y clave (texto), y rol si quieres uno." });
      }
      fin(g.anadir(quien, { id: txt1("id"), nombre: txt1("nombre"), clave: txt1("clave"), ...(d.rol !== undefined ? { rol: d.rol as string } : {}) }), 201);
    });
    return true;
  };

  return { atender };
}
