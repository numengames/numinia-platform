// qa-fin: the tester ends the QA session from the page (POST /qa/terminar, MOTOR_QA=1 only).
// What it does, and nothing more: it writes ONE small marker file `<sesiones>/qa-fin.json` (replaced atomically, never grows) and ONE
// telemetry line `k: "fin"` in sesiones-<day>.jsonl. Whatever runs the QA (the workshop's launcher, a script, a person) reads the marker
// and closes the session its own way: the server stops nothing, closes nobody and deletes nothing.
// The door follows voz-qa.ts: QA off → 404 as if the route did not exist; the page proves who it is with its guest token (401);
// the body is ignored (nothing is read from the client but «I am the one who ends it»); asking twice is harmless (the marker is
// replaced, `n` counts the asks). No address, name or disk path is ever written or answered.
// Layers: server only.
import { randomBytes } from "node:crypto";
import { mkdirSync } from "node:fs";
import { escribirDuradero } from "./duradero.ts";
import { join } from "node:path";
import type { IncomingMessage, ServerResponse } from "node:http";

export const ARCHIVO_FIN = "qa-fin.json";

export type QuienFin = { id: string; entity: number };
export type OpcionesFinQA = {
  qa: boolean;                                              // the server allows QA mode (MOTOR_QA=1)
  dir: string | null;                                       // the sessions folder; null = this server keeps no sessions (405)
  quien(token: string): QuienFin | null;                    // the guest behind a ticket (entity -1 when not connected)
  apuntar(entity: number, datos: Record<string, unknown>): void; // the telemetry line (Sesiones.fin)
  ahora?: () => number;
  log?: (line: string) => void;
};

export class FinQA {
  readonly dir: string | null;
  readonly stats = { pedidos: 0, rechazados: 0, fallos: 0 };
  private readonly o: OpcionesFinQA;
  private readonly log: (l: string) => void;

  constructor(o: OpcionesFinQA) {
    this.o = o; this.dir = o.qa ? o.dir : null; this.log = o.log ?? (() => {});
    if (this.dir) { try { mkdirSync(this.dir, { recursive: true }); } catch (e) { this.log(`[qa] no puedo usar la carpeta de sesiones: ${String((e as Error)?.message ?? e)}`); } }
  }

  /** `POST /qa/terminar`: returns false when the route is not ours (the dispatcher goes on); true once it answers. */
  atender(method: string, path: string, req: IncomingMessage, res: ServerResponse): boolean {
    if (path !== "/qa/terminar" || method !== "POST" || !this.o.qa) return false; // QA off: the route does not exist
    const responder = (status: number, body: Record<string, unknown>, extra: Record<string, string> = {}) => {
      if (status >= 400) this.stats.rechazados++;
      res.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...extra });
      res.end(JSON.stringify(body));
    };
    if (!this.dir) { responder(405, { error: "This server keeps no sessions folder, so it cannot mark the end of a QA." }, { allow: "GET" }); return true; }
    const token = /^Bearer\s+(\S+)$/i.exec(String(req.headers.authorization ?? ""))?.[1] ?? "";
    const q = token ? this.o.quien(token) : null;
    if (!q) { responder(401, { error: "Your guest ticket is missing: enter the world before ending the QA." }, { "www-authenticate": "Bearer" }); return true; }
    req.resume(); // the body says nothing: drop it
    this.stats.pedidos++;
    const t = new Date((this.o.ahora ?? Date.now)()).toISOString();
    const marca = { t, n: this.stats.pedidos };
    const destino = join(this.dir, ARCHIVO_FIN), tmp = join(this.dir, `.fin-${randomBytes(6).toString("hex")}`);
    void escribirDuradero(tmp, destino, JSON.stringify(marca) + "\n").then(
      () => {
        try { this.o.apuntar(q.entity, { n: marca.n }); } catch { /* the marker is safe; the line is a nicety */ }
        this.log("[qa] el probador terminó la QA desde la página");
        responder(201, { ok: true, t });
      },
      (e) => {
        this.stats.fallos++;
        this.log(`[qa] no puedo marcar el fin de la QA: ${String((e as Error)?.message ?? e)}`);
        responder(500, { error: "The server could not mark the end of the QA; tell whoever runs it." });
      },
    );
    return true;
  }
}
