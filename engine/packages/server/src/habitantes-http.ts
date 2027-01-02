// habitantes-http: the door numinia.com's owner panel uses to manage a world's own AI inhabitants over HTTP — camino
// A of «Add an AI» (B is an outside agent, agentes-http.ts). Same shape as that door, on purpose:
//   GET    /habitantes        -> { habitantes: [{ id, nombre, escalon }] }
//   POST   /habitantes        -> body: a whole habitante@1 object (the same as the chat order, once it exists) (201);
//                                escalón 4 (it builds) also needs a pass that may build («build-in-worlds» or an owner): 403 otherwise
//   DELETE /habitantes/<id>   -> the inhabitant's file is deleted (200)
// Who may: whoever carries a numinia.com world pass (the same verifier as the WebSocket, `aud` = this world) that
// holds `manage-organization` or is an owner (`dueno`). No pass configured at all = the door is shut (404, fail
// closed). 401 = no/invalid pass, 403 = a valid pass without the permission.
// CORS: only the panel's origins (panel-origenes.ts, MOTOR_PANEL_ORIGENES) are answered; any other Origin gets no CORS header. Never `*`.
// The work itself is done by habitantes.ts's GestionHabitantes (one code path, shared with the future chat order);
// this file only speaks HTTP. After a write, the service that walks and talks the inhabitants is told to reload
// (GestionHabitantes' own `recargar`): this door never restarts anything itself.
import type { IncomingMessage, ServerResponse } from "node:http";
import { paseDeGestion } from "./pase-http.ts";
import { demasiado, leerBearer, leerCuerpo, origenDe, preflight, respondedor } from "./puerta-http.ts";
import type { OrigenesPanel } from "./panel-origenes.ts";
import type { ConfigPase } from "./pase.ts";
import type { GestionHabitantes, ResultadoHabitante } from "./habitantes.ts";

/** The permission (numinia.com's STD-051 name) that lets a pass manage the world's inhabitants. */
export const PERMISO_HABITANTES = "manage-organization";
const CUERPO_MAX = 16_384; // bytes of a POST body: a whole habitante@1 (persona, ruta, saludo, respuestas…) fits

export type OpcionesHabitantesHttp = {
  origenesPanel: OrigenesPanel;                // the browser origins answered with CORS (panel-origenes.ts)
  pase: ConfigPase | null;                 // the world's pass settings; null = the door is disabled
  habitantes: () => GestionHabitantes | null; // null until the engine has started it
  ahora?: () => number;                    // the clock (ms); default Date.now
  log?: (line: string) => void;
};

/** The permission (numinia.com's STD-051 name) that lets a pass build; an inhabitant of escalón 4 builds, so creating one asks for it too. */
export const PERMISO_CONSTRUIR = "build-in-worlds";
const STATUS: Record<string, number> = { invalido: 400, conflicto: 409, "no-hay": 404, servidor: 500, "sin-permiso": 403 };

export function crearHabitantesHttp(o: OpcionesHabitantesHttp) {
  const ahora = o.ahora ?? Date.now;

  const responder = respondedor(o.origenesPanel);

  /** True when the request was for this door (and has been answered). */
  const atender = (method: string, path: string, req: IncomingMessage, res: ServerResponse): boolean => {
    const m = /^\/habitantes(?:\/([^/]*))?\/?$/.exec(path);
    if (!m) return false;
    const origen = origenDe(req);

    if (method === "OPTIONS") { preflight(res, o.origenesPanel, origen, "GET,POST,DELETE,OPTIONS"); return true; }
    if (!o.pase) { // fail closed: a world that checks no passes cannot tell who is asking
      responder(res, origen, 404, { error: "habitantes-desactivado", texto: "Este mundo no acepta pases (falta MOTOR_PASE_CLAVE): la gestión de habitantes por HTTP está desactivada." });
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
    if (!token) { responder(res, origen, 401, { error: "sin-pase", texto: `Falta el pase de ${o.pase.emisor}: envíalo en la cabecera Authorization: Bearer ***` }, { "www-authenticate": "Bearer" }); return true; }
    const v = paseDeGestion(token, o.pase, ahora(), PERMISO_HABITANTES, "Tu pase no deja gestionar los habitantes de este mundo: hace falta el permiso de gestionar la organización.");
    if (!v.ok) {
      if (v.code === 401) o.log?.(`[habitantes] pase rechazado en HTTP: ${v.error}`);
      responder(res, origen, v.code, { error: v.error, texto: v.texto }, v.code === 401 ? { "www-authenticate": "Bearer" } : {});
      return true;
    }
    const g = o.habitantes();
    if (!g) { responder(res, origen, 503, { error: "arrancando", texto: "El mundo está arrancando; vuelve a probar en un momento." }); return true; }

    const fin = (r: ResultadoHabitante, okCode: number) => {
      if (r.ok) responder(res, origen, okCode, { ok: true, texto: r.texto, ...(r.habitante ? { habitante: r.habitante } : {}) });
      else responder(res, origen, STATUS[r.motivo], { error: r.motivo, texto: r.texto });
    };
    if (method === "GET") { responder(res, origen, 200, { habitantes: g.listar() }); return true; }
    if (method === "DELETE") { fin(g.quitar(id!), 200); return true; }

    // POST: the body is a whole habitante@1 object (validated by validarHabitante inside GestionHabitantes.anadir)
    void leerCuerpo(req, CUERPO_MAX).then((txt) => {
      if (txt === null) return demasiado(req, res, responder, origen, `El cuerpo pasa de ${CUERPO_MAX} bytes.`);
      let b: unknown;
      try { b = JSON.parse(txt); } catch { return responder(res, origen, 400, { error: "json", texto: "El cuerpo no es JSON." }); }
      fin(g.anadir(b, { puedeConstruir: v.pase.dueno || v.pase.permisos.includes(PERMISO_CONSTRUIR) }), 201); // escalón 4 builds: only a pass that may build can assign it (t_6c1f98aa)
    });
    return true;
  };

  return { atender };
}
