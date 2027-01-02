// apps-http (M20): the door an ADMIN uses to read, edit and reload a world app's script without restarting the world.
//   GET  /apps/<id>/main.ts        -> the script's text (text/plain)
//   PUT  /apps/<id>/main.ts        -> body = the new text; it is tried in a throwaway sandbox, written atomically, then swapped in
//   POST /apps/<id>/recargar       -> re-read the folder from disk and swap the script in (after an edit by file)
// Who may (admin only; a script is server code, never shown or changed from a page): whoever carries a numinia.com world pass for
// this world that holds `manage-organization` or is an owner (as /funciones), OR the world's administration code as a Bearer token
// (as /mundo; timing-safe, the brake of freno.ts, shared with /mundo and /dueño = 429). No pass configured and no code = the door is shut (404, fail closed).
// A10-M1: a script never does more than whoever wrote it could: if app.json asks for receivers of the cable (`cable.hace`), a pass also needs
// `build-in-worlds` to PUT the text. The administration code and the disk belong to whoever runs the world, who may do everything.
// 401 = nothing valid, 403 = a valid pass without the permission, 404 = no such app/script, 413 = text over the main.ts cap,
// 422 = the new text does not load (and nothing was written), 429 = too many wrong codes.
// CORS: only the panel's origins (panel-origenes.ts, MOTOR_PANEL_ORIGENES); never `*`.
import type { IncomingMessage, ServerResponse } from "node:http";
import { APP_MAIN_MAX } from "./apps.ts";
import type { EjecutorApps, ResultadoRecarga } from "./apps-ejecutar.ts";
import { PERMISO_FUNCIONES } from "./funciones-http.ts";
import { paseDeGestion } from "./pase-http.ts";
import { demasiado, leerBearer, leerCuerpo, origenDe, preflight, respondedor } from "./puerta-http.ts";
import type { OrigenesPanel } from "./panel-origenes.ts";
import { EMISOR_DEFECTO } from "./pase.ts";
import type { ConfigPase } from "./pase.ts";
import { crearFrenoAdmin, type Freno } from "./freno.ts";
import { ipDeConexion } from "./tope-ip.ts";
import { comprobadorAdmin } from "./secret.ts";

export const RUTA_APPS = /^\/apps\/([a-z0-9][a-z0-9-]{0,31})\/(main\.ts|recargar)\/?$/;

export type OpcionesAppsHttp = {
  origenesPanel: OrigenesPanel; // the browser origins answered with CORS (panel-origenes.ts)
  pase: ConfigPase | null; admin?: string; ejecutor: () => EjecutorApps; ahora?: () => number; log?: (l: string) => void;
  proxyConfiable?: boolean; // as ServerOptions.proxyConfiable
  freno?: Freno; // the server's one brake for the administration code (freno.ts); none = its own
};
const STATUS: Record<string, number> = { ausente: 404, "sin-main": 409, grande: 413, tipos: 422, carga: 422, app: 422 };

export function crearAppsHttp(o: OpcionesAppsHttp) {
  const ahora = o.ahora ?? Date.now;
  const esAdmin = comprobadorAdmin(o.admin);
  const freno = o.freno ?? crearFrenoAdmin(); // wrong codes, per origin address

  const responder = respondedor(o.origenesPanel);

  /** Who is asking: null = allowed; else the answer to give. */
  const autorizar = (req: IncomingMessage, escribeActua = false): { code: number; error: string; texto: string; extra?: Record<string, string> } | { quien: string } => {
    const token = leerBearer(req);
    if (!token) return { code: 401, error: "sin-credencial", texto: `Falta el pase de ${o.pase?.emisor ?? EMISOR_DEFECTO} o el código de administración: envíalo en la cabecera Authorization: Bearer <…>`, extra: { "www-authenticate": "Bearer" } };
    const t = ahora();
    const origen = ipDeConexion(req.socket.remoteAddress, req.headers["x-forwarded-for"], o.proxyConfiable === true);
    if (freno.espera(origen, t) > 0) return { code: 429, error: "demasiados-intentos", texto: "Demasiados códigos equivocados; espera diez minutos.", extra: { "retry-after": "600" } };
    if (o.pase && token.split(".").length === 3) {
      const v = paseDeGestion(token, o.pase, t, PERMISO_FUNCIONES, "Tu pase no deja cambiar los scripts de este mundo: hace falta el permiso de gestionar la organización.");
      const c = v.ok && escribeActua ? paseDeGestion(token, o.pase, t, "build-in-worlds", "El script de esta app cambia cosas del mundo («cable.hace» en app.json): para escribirlo hace falta también el permiso de construir.") : null;
      if (c && !c.ok) return c;
      if (v.ok) return { quien: `el pase ${v.pase.sub}` };
      if (v.code === 403) return v;
      freno.fallo(origen, t); o.log?.(`[apps] pase rechazado en HTTP: ${v.error}`);
      return { code: 401, error: v.error, texto: v.texto, extra: { "www-authenticate": "Bearer" } };
    }
    if (esAdmin?.(token)) return { quien: "el código de administración" };
    freno.fallo(origen, t); o.log?.("[apps] código de administración equivocado (scripts)");
    return { code: 401, error: "credencial", texto: esAdmin || o.pase ? "Ese pase o código no vale." : "Este mundo no tiene pase ni código de administración: los scripts no se pueden cambiar por HTTP.", extra: { "www-authenticate": "Bearer" } };
  };

  /** True when the request was for this door (and has been answered). */
  const atender = (method: string, path: string, req: IncomingMessage, res: ServerResponse): boolean => {
    const m = RUTA_APPS.exec(path);
    if (!m) return false;
    const [, id, que] = m;
    const origen = origenDe(req);
    if (method === "OPTIONS") { preflight(res, o.origenesPanel, origen, "GET,PUT,POST,OPTIONS"); return true; }
    if (!o.pase && !esAdmin) { responder(res, origen, 404, { error: "scripts-desactivado", texto: "Este mundo no acepta pases ni tiene código de administración: cambiar sus scripts por HTTP está desactivado." }); return true; }
    const permitido = que === "main.ts" ? ["GET", "PUT"] : ["POST"];
    if (!permitido.includes(method)) { responder(res, origen, 405, { error: "metodo", texto: `Aquí vale: ${permitido.join(", ")}, OPTIONS.` }, { allow: `${permitido.join(", ")}, OPTIONS` }); return true; }
    const a = autorizar(req, method === "PUT" && o.ejecutor().actua(id));
    if (!("quien" in a)) { responder(res, origen, a.code, { error: a.error, texto: a.texto }, a.extra); return true; }
    const ej = o.ejecutor();
    if (!ej.tiene(id)) { responder(res, origen, 404, { error: "ausente", texto: `No hay una app «${id}» con main.ts corriendo en este mundo.` }); return true; }
    const dar = (r: ResultadoRecarga) => r.ok
      ? responder(res, origen, 200, { ok: true, app: id, version: r.version, sha256: r.sha256, script: ej.estadoDe(id) })
      : responder(res, origen, STATUS[r.motivo] ?? 422, { error: r.motivo, texto: r.detalle });
    if (method === "GET") { const t = ej.leerTexto(id); responder(res, origen, t === null ? 404 : 200, t === null ? { error: "sin-main", texto: "La app no tiene main.ts." } : t); return true; }
    if (method === "POST") { void ej.recargar(id).then((r) => { if (r.ok) o.log?.(`[apps] ${a.quien} recargó «${id}»`); dar(r); }); return true; }
    void leerCuerpo(req, APP_MAIN_MAX, "recibidos").then((txt) => {
      if (txt === null) return demasiado(req, res, responder, origen, `El cuerpo pasa de ${APP_MAIN_MAX} bytes (limits.json app_main_max_kb).`);
      void ej.escribir(id, txt).then((r) => { if (r.ok) o.log?.(`[apps] ${a.quien} cambió «${id}»/main.ts`); dar(r); });
    });
    return true;
  };

  return { atender };
}
