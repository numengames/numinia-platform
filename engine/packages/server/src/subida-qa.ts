// subida-qa: the one door of the QA uploads (POST of one finished media file, kept in a folder of the world's sessions), with what
// tells one kind from another as data; and the one answer to «who is sending this?». voz-qa.ts and clips-qa.ts are its two kinds.
import { randomBytes } from "node:crypto";
import { mkdirSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import type { IncomingHttpHeaders, IncomingMessage, ServerResponse } from "node:http";
import { today, verificar } from "../../instance/src/identidad.ts";
import { escribirDuradero } from "./duradero.ts";

const MB = 1024 * 1024;

/** The guest behind a ticket and, when connected right now, their connection (a numinia.com person is found by the guest token
 * their page still holds); null without a valid ticket. */
export function crearQuienEnvia<C extends { invitado?: string | null; who?: { id: string } | null }>(firmar: (texto: string) => string, conexiones: () => readonly C[]): (token: string) => { id: string; conexion: C | undefined } | null {
  return (token) => {
    const v = verificar(firmar, token, today());
    return v ? { id: v.id, conexion: conexiones().find((c) => (c.invitado ?? c.who?.id) === v.id) } : null;
  };
}

export type Remitente = { id: string; entity: number };
export type OpcionesSubidaQA = {
  qa: boolean;                                            // the server allows QA mode (MOTOR_QA=1)
  dir: string | null;                                     // <sesiones folder>/<kind>; null = this server keeps no sessions (405)
  quien(token: string): Remitente | null;                 // the guest behind a ticket (entity -1 when not connected)
  ip(req: IncomingMessage): string | null;                // the address a connection counts under (null = local, never capped)
  apuntar(entity: number, datos: Record<string, unknown>): void; // the telemetry line
  topeMB?: number; totalMB?: number; alaVez?: number;     // tests: smaller caps
  log?: (line: string) => void;
};

export type ClaseSubidaQA<T extends string> = {
  ruta: string;
  ficheros: RegExp;                                       // what already in the folder counts for the total
  topeMB: number; totalMB: number; alaVez: number;
  tipo(contentType: string | undefined): T | null;
  valido(tipo: T, bytes: Uint8Array): boolean;            // the first bytes agree with the type
  /** Called once the body is whole: what the client claims (bounded), and how the file will be named. */
  recibido(cabeceras: IncomingHttpHeaders): { datos: Record<string, unknown>; nombre(tipo: T, sufijo: string): string };
  errores: { sinCarpeta: string; sinBillete: string; tipo: string; grande(mb: number): string; ocupado: string; deUnoEnUno: string; vacio: string; lleno(mb: number): string; noGuardado: string };
  avisos: {                                              // the kind's own log lines
    carpeta(log: (l: string) => void, fallo: string): void; noGuardado(log: (l: string) => void, fallo: string): void; guardado(log: (l: string) => void, detalle: string): void;
  };
};

export class SubidaQA<T extends string> {
  readonly dir: string | null;
  readonly stats = { guardados: 0, rechazados: 0, bytes: 0, fallos: 0 };
  private readonly o: OpcionesSubidaQA;
  private readonly clase: ClaseSubidaQA<T>;
  private readonly log: (l: string) => void;
  private enCurso = 0;
  private readonly porIp = new Set<string>();
  private total = 0; // bytes already in the folder

  constructor(clase: ClaseSubidaQA<T>, o: OpcionesSubidaQA) {
    this.clase = clase; this.o = o; this.dir = o.qa ? o.dir : null; this.log = o.log ?? (() => {});
    if (!this.dir) return;
    try { mkdirSync(this.dir, { recursive: true }); for (const f of readdirSync(this.dir)) if (clase.ficheros.test(f)) this.total += statSync(join(this.dir, f)).size; }
    catch (e) { clase.avisos.carpeta(this.log, String((e as Error)?.message ?? e)); }
  }

  /** The kind's POST route: returns false when the route is not ours (the dispatcher goes on); true once it answers. */
  atender(method: string, path: string, req: IncomingMessage, res: ServerResponse): boolean {
    const clase = this.clase, errores = clase.errores;
    if (path !== clase.ruta || method !== "POST" || !this.o.qa) return false; // QA off: the route does not exist
    const responder = (status: number, body: Record<string, unknown>, extra: Record<string, string> = {}) => {
      if (status >= 400) this.stats.rechazados++;
      res.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...extra });
      res.end(JSON.stringify(body));
    };
    const cortar = (status: number, error: string) => { // answer without reading the rest of the body, then close
      this.stats.rechazados++;
      res.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", connection: "close" });
      res.end(JSON.stringify({ error }), () => req.destroy());
    };
    if (!this.dir) { responder(405, { error: errores.sinCarpeta }, { allow: "GET" }); return true; }
    const token = /^Bearer\s+(\S+)$/i.exec(String(req.headers.authorization ?? ""))?.[1] ?? "";
    const q = token ? this.o.quien(token) : null;
    if (!q) { responder(401, { error: errores.sinBillete }, { "www-authenticate": "Bearer" }); return true; }
    const tipo = clase.tipo(req.headers["content-type"]);
    if (!tipo) { responder(415, { error: errores.tipo }); return true; }
    const tope = (this.o.topeMB ?? clase.topeMB) * MB, dicho = Number(req.headers["content-length"] ?? NaN);
    if (dicho > tope) { cortar(413, errores.grande(tope / MB)); return true; }
    if (this.enCurso >= (this.o.alaVez ?? clase.alaVez)) { responder(503, { error: errores.ocupado }, { "retry-after": "5" }); return true; }
    const ip = this.o.ip(req);
    if (ip !== null && this.porIp.has(ip)) { responder(429, { error: errores.deUnoEnUno }, { "retry-after": "5" }); return true; }

    this.enCurso++; if (ip !== null) this.porIp.add(ip);
    let libre = false, cortado = false, n = 0;
    const soltar = () => { if (!libre) { libre = true; this.enCurso--; if (ip !== null) this.porIp.delete(ip); } };
    res.on("close", soltar); // answered, or the page went away
    const trozos: Buffer[] = [];
    req.on("data", (c: Buffer) => {
      if (cortado) return;
      n += c.length;
      if (n > tope) { cortado = true; trozos.length = 0; cortar(413, errores.grande(tope / MB)); return; }
      trozos.push(c);
    });
    req.on("error", () => { cortado = true; }); // the page went away mid-upload: nothing is kept
    req.on("end", () => {
      if (cortado) return;
      const recibido = clase.recibido(req.headers);
      void this.guardar(tipo, Buffer.concat(trozos, n), recibido, q).then(([status, body]) => responder(status, body));
    });
    return true;
  }

  private async guardar(tipo: T, bytes: Buffer, recibido: ReturnType<ClaseSubidaQA<T>["recibido"]>, q: Remitente): Promise<[number, Record<string, unknown>]> {
    const clase = this.clase;
    if (bytes.length === 0) return [422, { error: clase.errores.vacio }];
    if (!clase.valido(tipo, bytes)) return [422, { error: `The bytes do not look like a ${tipo} file.` }];
    const total = (this.o.totalMB ?? clase.totalMB) * MB;
    if (this.total + bytes.length > total) return [507, { error: clase.errores.lleno(total / MB) }];
    const dir = this.dir!, fichero = recibido.nombre(tipo, randomBytes(2).toString("hex")), tmp = join(dir, `.subiendo-${randomBytes(6).toString("hex")}`);
    this.total += bytes.length; // reserved before writing: two at once never pass the total
    try { await escribirDuradero(tmp, join(dir, fichero), bytes); }
    catch (e) {
      this.total -= bytes.length; this.stats.fallos++;
      clase.avisos.noGuardado(this.log, String((e as Error)?.message ?? e));
      return [500, { error: clase.errores.noGuardado }];
    }
    this.stats.guardados++; this.stats.bytes += bytes.length;
    const hecho = { fichero, tipo, bytes: bytes.length, ...recibido.datos };
    try { this.o.apuntar(q.entity, { ...hecho }); } catch { /* the file is safe; the line is a nicety */ }
    clase.avisos.guardado(this.log, `${fichero} (${bytes.length} bytes)`);
    return [201, hecho];
  }
}
