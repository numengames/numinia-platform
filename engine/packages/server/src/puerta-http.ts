// puerta-http: the HTTP frame the four management doors share (/agentes, /habitantes, /funciones, /apps): origin and CORS,
// preflight, the Bearer token, a body read under a cap, and the answer. Who may pass is each door's own call (pase-http.ts).
import type { IncomingMessage, ServerResponse } from "node:http";
import { permitirPanel } from "./panel-origenes.ts";
import type { OrigenesPanel } from "./panel-origenes.ts";

export const origenDe = (req: IncomingMessage): string | undefined => typeof req.headers.origin === "string" ? req.headers.origin : undefined;

/** The token of `Authorization: Bearer <token>`; undefined when there is none. */
export const leerBearer = (req: IncomingMessage): string | undefined =>
  /^Bearer\s+(\S+)\s*$/i.exec(typeof req.headers.authorization === "string" ? req.headers.authorization : "")?.[1];

/** A door's answerer: a string goes as plain text, anything else as JSON; CORS only for the panel's origins. */
export const respondedor = (origenes: OrigenesPanel) =>
  (res: ServerResponse, origen: string | undefined, code: number, body: unknown, extra: Record<string, string> = {}): void => {
    const h: Record<string, string> = { "content-type": typeof body === "string" ? "text/plain; charset=utf-8" : "application/json; charset=utf-8", "cache-control": "no-store", vary: "Origin", ...extra };
    permitirPanel(h, origenes, origen);
    res.writeHead(code, h);
    res.end(typeof body === "string" ? body : JSON.stringify(body));
  };

/** Answers the browser's preflight (no credential travels with it). `metodos`: the value of access-control-allow-methods. */
export function preflight(res: ServerResponse, origenes: OrigenesPanel, origen: string | undefined, metodos: string): void {
  const h: Record<string, string> = { vary: "Origin", "cache-control": "no-store" };
  if (permitirPanel(h, origenes, origen)) {
    h["access-control-allow-methods"] = metodos;
    h["access-control-allow-headers"] = "Authorization, Content-Type";
    h["access-control-max-age"] = "600";
  }
  res.writeHead(204, h); res.end();
}

/** The body as text; null when it passes `max` bytes or the request fails. Over the cap it stops keeping what arrives, and
 *  `demasiado` closes the socket. `cuenta` says which bytes the cap counts: those of the decoded text (bytes that are not
 *  UTF-8 weigh more once replaced) or those received. */
export const leerCuerpo = (req: IncomingMessage, max: number, cuenta: "texto" | "recibidos" = "texto"): Promise<string | null> => new Promise((ok) => {
  const trozos: (string | Buffer)[] = []; let n = 0, fin = false;
  if (cuenta === "texto") req.setEncoding("utf8");
  req.on("data", (c: string | Buffer) => { n += Buffer.byteLength(c); if (n > max) { if (!fin) { fin = true; ok(null); } } else trozos.push(c); });
  req.on("end", () => { if (!fin) ok(cuenta === "texto" ? trozos.join("") : Buffer.concat(trozos as Buffer[]).toString("utf8")); });
  req.on("error", () => { if (!fin) ok(null); });
});

/** The 413 for a body over the cap: answers, then drops the rest of the upload. */
export function demasiado(req: IncomingMessage, res: ServerResponse, responder: ReturnType<typeof respondedor>, origen: string | undefined, texto: string): void {
  res.once("finish", () => req.destroy());
  responder(res, origen, 413, { error: "grande", texto }, { connection: "close" });
}
