// mundo-http: the web door of the world's zip (CopiaMundo, the /mundo routes): who may, the upload, the restart.
import { createWriteStream, existsSync, readdirSync, statSync } from "node:fs";
import { mkdir, rm, statfs } from "node:fs/promises";
import type { IncomingMessage, ServerResponse } from "node:http";
import { basename, dirname, join, resolve } from "node:path";
import { finished } from "node:stream";
import type { Result } from "../../core/src/index.ts";
import { CAMBIO_NOTA, cambiarDatos, cambiarPartes, cambiosDeMundo, sello } from "./mundo-cambio.ts";
import { appsFuera, avisoFuera, exportarMundo, inventario, MB, TOPES } from "./mundo-exportar.ts";
import type { Modo, Origen } from "./mundo-exportar.ts";
import { importarMundo } from "./mundo-importar.ts";
import { MAL_CODIGO, PAGINA, paginaEnIdioma, SIN_CODIGO } from "./mundo-pagina.ts";
import { ADMIN_MIN, comprobadorAdmin } from "./secret.ts";
import type { Motor } from "./version.ts";
import { ErrorZip } from "./zip.ts";
import type { TopesZip } from "./zip.ts";
import { crearFrenoAdmin, FRENO_ADMIN_MAX, FRENO_ADMIN_VENTANA_MS, type Freno } from "./freno.ts";
import { ipDeConexion } from "./tope-ip.ts";

export const RESERVA = 256 * MB;    // disk always left free
export const FALLOS_MAX = FRENO_ADMIN_MAX; // wrong codes in FALLOS_VENTANA_MS before the route answers 429 (freno.ts)
export const FALLOS_VENTANA_MS = FRENO_ADMIN_VENTANA_MS;
export { ADMIN_MIN };

const MODOS: readonly string[] = ["copia", "plantilla"];

export type OpcionesCopia = {
  datos: string | null;          // DATOS_DIR (null: nothing to copy, the route answers 404)
  subidas: string | null;        // ACTIVOS_DIR (an upload needs it to be datos/activos)
  aventura?: string | null;      // the adventure the world runs (copied; swapped only inside a world folder)
  entorno?: string | null;       // the world's entorno/ (entorno.json, elementos.json)
  apps?: string | null;          // the world's apps/ (unset = <mundo>/apps; swapped only inside a world folder)
  mundo?: string | null;         // MOTOR_MUNDO: the world folder; an upload swaps datos/ aventura/ entorno/ in it
  proxyConfiable?: boolean;      // as ServerOptions.proxyConfiable: whose X-Forwarded-For is believed
  admin?: string;                // the administration code; under ADMIN_MIN characters = no administration (403)
  dondeCodigo?: string;          // where the code can be read (shown on the page; never the code)
  idioma?: string;               // the world's language: the page is in English on any but es
  version: string;
  motor?: Motor;                 // what the zip says made it (and pins in compose.yml); default {build: version}
  vaciar(): Promise<void>;       // write what the features have pending (before a download)
  apagar(): Promise<void>;       // stop the world: no tick, nobody connected, everything flushed (before the swap)
  validar?(datosNuevo: string): Result<void> | Promise<Result<void>>; // the pieces the server runs check the extracted datos/ (read only) BEFORE anything is stopped or swapped
  reiniciar(): void;             // after the swap: the server exits and systemd (or the container) starts it again
  topes?: TopesZip & { zip: number };
  log?: (l: string) => void;
  ahora?: () => number;
  freno?: Freno; // the server's one brake for the administration code (freno.ts); none = its own
};

export class CopiaMundo {
  readonly stats = { descargas: 0, subidas: 0, rechazadas: 0, codigosMal: 0 };
  private readonly o: OpcionesCopia;
  private readonly log: (l: string) => void;
  private readonly esAdmin: ((codigo: string) => boolean) | null;
  private readonly freno: Freno; // wrong codes, per origin address
  private ocupada = false;
  private upload = Promise.resolve();

  /** After HTTP admission stops, join even an upload whose client already disconnected. */
  pendingUpload(): Promise<void> { return this.upload; }

  constructor(o: OpcionesCopia) {
    this.o = o; this.log = o.log ?? (() => {});
    this.esAdmin = comprobadorAdmin(o.admin);
    this.freno = o.freno ?? crearFrenoAdmin();
  }

  get activa(): boolean { return !!this.esAdmin && !!this.o.datos; }
  private get motor(): Motor { return this.o.motor ?? { build: this.o.version, commit: null, imagen: null }; }
  private get origen(): Origen { return { datos: this.o.datos!, subidas: this.o.subidas, aventura: this.o.aventura ?? null, entorno: this.o.entorno ?? null, apps: this.o.apps !== undefined ? this.o.apps : this.o.mundo ? join(this.o.mundo, "apps") : null }; }

  /** Answers every /mundo route; returns false for any other path. */
  atender(method: string, path: string, req: IncomingMessage, res: ServerResponse): boolean {
    if (path !== "/mundo" && path !== "/mundo/" && !path.startsWith("/mundo/")) return false;
    const json = (status: number, body: Record<string, unknown>, extra: Record<string, string> = {}) => {
      if (status >= 400) this.stats.rechazadas++;
      res.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...extra });
      res.end(JSON.stringify(body));
    };
    const cortar = (status: number, error: string) => {
      this.stats.rechazadas++;
      res.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", connection: "close" });
      res.end(JSON.stringify({ error }), () => req.destroy());
    };
    if ((path === "/mundo" || path === "/mundo/") && method === "GET") {
      res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-frame-options": "DENY", "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; form-action 'self'; frame-ancestors 'none'" });
      res.end(paginaEnIdioma(PAGINA(this.o.version, this.activa, this.o.dondeCodigo ?? "lo pone quien arranca este servidor: pídeselo a quien lo instaló o lo aloja"), this.o.idioma));
      return true;
    }
    if (path !== "/mundo/zip" && path !== "/mundo/estado") { json(404, { error: `no existe ${path}`, hay: ["/mundo", "/mundo/zip", "/mundo/estado"] }); return true; }
    if (!this.o.datos) { json(404, { error: "Este servidor no guarda el mundo en disco (sin DATOS_DIR ni MOTOR_MUNDO)." }); return true; }
    if (!this.esAdmin) { method === "PUT" ? cortar(403, SIN_CODIGO) : json(403, { error: SIN_CODIGO }); return true; }
    const ahora = (this.o.ahora ?? Date.now)();
    const origen = ipDeConexion(req.socket.remoteAddress, req.headers["x-forwarded-for"], this.o.proxyConfiable === true);
    const frenado = () => this.freno.espera(origen, ahora) > 0;
    const demasiados = () => method === "PUT" ? cortar(429, DEMASIADOS) : json(429, { error: DEMASIADOS }, { "retry-after": "600" });
    if (frenado()) { demasiados(); return true; }
    const bueno = (codigo: string) => {
      const ok = this.esAdmin!(codigo);
      if (!ok) { this.freno.fallo(origen, ahora); this.stats.codigosMal++; this.log("[mundo] código de administración equivocado"); }
      return ok;
    };
    const bearer = /^Bearer\s+(\S+)$/i.exec(String(req.headers.authorization ?? ""))?.[1] ?? "";

    if (method === "POST" && path === "/mundo/zip") { // the page's button: a form, so the browser downloads it itself
      let body = "", size = 0;
      req.setEncoding("utf8");
      req.on("data", (c: string) => { size += c.length; if (size <= 4096) body += c; else req.destroy(); });
      req.on("end", () => {
        const codigo = new URLSearchParams(body).get("codigo") ?? "";
        if (frenado()) return void demasiados(); // other forms from this address may have failed while this body arrived
        if (!bueno(codigo)) { // the page's form: answer a page, not JSON
          this.stats.rechazadas++;
          res.writeHead(401, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
          return void res.end(paginaEnIdioma(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Código equivocado</title><p style="font:16px system-ui;margin:2rem">${MAL_CODIGO} <a href="/mundo">Volver</a></p>`, this.o.idioma));
        }
        const modo = new URLSearchParams(body).get("modo") ?? "copia";
        if (!MODOS.includes(modo)) return void json(400, { error: MAL_MODO });
        void this.descargar(res, modo as Modo);
      });
      return true;
    }
    if (!bueno(bearer)) { method === "PUT" ? cortar(401, MAL_CODIGO) : json(401, { error: MAL_CODIGO }, { "www-authenticate": "Bearer" }); return true; }
    if (method === "GET" && path === "/mundo/zip") { // an unknown mode is refused: never fall back to the full copy
      const modo = new URLSearchParams(String(req.url ?? "").split("?")[1] ?? "").get("modo") ?? "copia";
      if (!MODOS.includes(modo)) json(400, { error: MAL_MODO }); else void this.descargar(res, modo as Modo);
      return true;
    }
    if (method === "GET" && path === "/mundo/estado") { json(200, this.estado()); return true; }
    if (method === "PUT" && path === "/mundo/zip") {
      if (this.ocupada) cortar(409, "Ya se está subiendo otro mundo: espera a que termine.");
      else this.upload = this.subir(req, res, cortar, json);
      return true;
    }
    json(405, { error: "en /mundo/zip: GET o POST para descargar, PUT para subir" }, { allow: "GET, POST, PUT" });
    return true;
  }

  estado(): Record<string, unknown> {
    const inv = inventario(this.origen);
    const bytes = inv.reduce((s, f) => s + statSync(f.disco).size, 0);
    const padre = this.o.mundo ? resolve(this.o.mundo) : dirname(resolve(this.o.datos!));
    const antes = existsSync(padre) ? readdirSync(padre).filter((f) => /^(datos|aventura|entorno|apps)\.antes-/.test(f)).sort() : [];
    return { schema: "numinia-engine/mundo-estado@2", motor: this.o.version, carpetaDeMundo: !!this.o.mundo, ficheros: inv.length, subidos: inv.filter((f) => f.parte === "activo").length, aventura: inv.filter((f) => f.parte === "aventura").length, entorno: inv.filter((f) => f.parte === "entorno").length, apps: new Set(inv.filter((f) => f.parte === "app").map((f) => f.ruta.split("/")[1])).size, bytes, avisos: appsFuera(this.origen.apps).map(avisoFuera), copiasAnteriores: antes, subir: this.puedeSubir() ?? "sí" };
  }

  /** Why this server cannot take an uploaded world (null = it can). */
  private puedeSubir(): string | null {
    const datos = resolve(this.o.datos!);
    if (this.o.subidas && resolve(this.o.subidas) !== join(datos, "activos")) return "este servidor guarda las subidas fuera de datos/ (ACTIVOS_DIR): no se puede cambiar el mundo de una vez";
    if (this.o.mundo && datos !== join(resolve(this.o.mundo), "datos")) return "los datos de este servidor (DATOS_DIR) no están en su carpeta de mundo (MOTOR_MUNDO)";
    return null;
  }

  private async descargar(res: ServerResponse, modo: Modo): Promise<void> {
    try {
      await this.o.vaciar();
    } catch {
      this.stats.rechazadas++;
      this.log("[mundo] descarga cancelada: no se pudo confirmar el guardado");
      res.writeHead(503, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
      res.end(JSON.stringify({ error: "No se pudo confirmar el guardado. Revisa el almacenamiento y vuelve a intentar la descarga." }));
      return;
    }
    const nombre = `mundo-${modo === "plantilla" ? "plantilla-" : ""}${sello()}.zip`;
    res.writeHead(200, { "content-type": "application/zip", "content-disposition": `attachment; filename="${nombre}"`, "cache-control": "no-store" });
    try {
      const r = await exportarMundo(res, this.origen, this.motor, new Date(), modo, this.o.idioma);
      res.end();
      this.stats.descargas++;
      for (const a of r.avisos) this.log(`[mundo] ojo: ${a}`);
      this.log(`[mundo] descargado (${modo}): ${r.ficheros} ficheros, ${(r.bytes / MB).toFixed(1)} MB`);
    } catch (e) {
      this.log(`[mundo] la descarga se cortó: ${String((e as Error)?.message ?? e)}`);
      res.destroy();
    }
  }

  private async subir(req: IncomingMessage, res: ServerResponse, cortar: (s: number, e: string) => void, json: (s: number, b: Record<string, unknown>) => void): Promise<void> {
    const topes = this.o.topes ?? TOPES;
    const no = this.puedeSubir();
    if (no) return cortar(409, `No se puede: ${no}.`);
    const largo = Number(req.headers["content-length"] ?? NaN);
    if (!Number.isFinite(largo)) return cortar(411, "Falta Content-Length: sube el zip entero de una vez.");
    if (largo > topes.zip) return cortar(413, `El zip pasa de ${Math.round(topes.zip / MB)} MB.`);
    this.ocupada = true; // before the first await: two uploads at the same instant must not both pass
    const datos = resolve(this.o.datos!), padre = this.o.mundo ? resolve(this.o.mundo) : dirname(datos);
    const marca = `${process.pid}-${Date.now().toString(36)}`;
    const zip = join(padre, `.mundo-subida-${marca}.zip`), nuevo = join(padre, `.mundo-nuevo-${marca}`);
    const limpiar = () => Promise.all([rm(zip, { force: true }), rm(nuevo, { recursive: true, force: true })]);
    let cambiando = false;
    try { // every way out from here releases `ocupada` (finally), except the one that goes on to swap and restart
      try {
        await mkdir(padre, { recursive: true });
        const libre = await statfs(padre).then((s) => s.bavail * s.bsize);
        if (libre < largo * 2 + RESERVA) return cortar(507, `No hay sitio en el disco del servidor: hacen falta ${Math.ceil((largo * 2 + RESERVA) / MB)} MB libres y hay ${Math.floor(libre / MB)}.`);
      } catch (e) { return cortar(500, `El servidor no puede usar ${padre}: ${(e as Error).message}`); }
      const recibido = await new Promise<number>((ok, ko) => {
        const out = createWriteStream(zip, { flags: "wx", mode: 0o640 });
        let n = 0;
        req.on("data", (c: Buffer) => { n += c.length; if (n > largo) { req.destroy(); ko(new ErrorZip("grande", "llegaron más bytes de los que dijo Content-Length")); } });
        req.on("aborted", () => ko(new ErrorZip("cortado", "la subida se cortó")));
        req.on("error", () => ko(new ErrorZip("cortado", "la subida se cortó")));
        // gone during the awaits above: "aborted" has already fired and the pipe would wait for ever, busy for good
        if (req.destroyed) ko(new ErrorZip("cortado", "la subida se cortó"));
        out.on("error", ko);
        out.on("finish", () => ok(n));
        req.pipe(out);
      });
      if (recibido !== largo) throw new ErrorZip("cortado", `llegaron ${recibido} bytes de ${largo}: vuelve a subirlo`);
      const r = await importarMundo(zip, nuevo, topes);
      // the unpacking ends parsing datos/ and the check starts parsing it again: without a turn of the loop between them the
      // two add up in one stall. A timer (not setImmediate) so that due timers and pending requests are served first.
      await new Promise<void>((ok) => setTimeout(ok, 1));
      const datosNuevo = join(nuevo, "datos");
      const compatible = this.o.validar && existsSync(datosNuevo) ? await this.o.validar(datosNuevo) : null;
      if (compatible && !compatible.ok) {
        throw new ErrorZip("piezas", `los datos de ese mundo no los acepta esta versión (${compatible.issues.map((i) => `${i.path}: ${i.message}`).join("; ")}). No se ha tocado nada: vuelve atrás o migra una copia`);
      }
      await rm(zip, { force: true });
      this.stats.subidas++;
      for (const a of r.avisos) this.log(`[mundo] ojo: ${a}`);
      const soloDatos = !this.o.mundo && r.partes.some((p) => p !== "datos");
      this.log(`[mundo] subido y comprobado: ${r.ficheros} ficheros, ${(r.bytes / MB).toFixed(1)} MB (${r.esquema}, copia de ${r.motor || "?"}, ${r.creado || "?"}); cambio el mundo y reinicio${soloDatos ? " (sin carpeta de mundo: solo datos/; su aventura, su entorno y sus apps no se usan)" : ""}`);
      res.writeHead(200, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", connection: "close" });
      res.end(JSON.stringify({ ok: true, ficheros: r.ficheros, bytes: r.bytes, esquema: r.esquema, copiaDe: r.motor, hecho: r.creado, avisos: r.avisos, mensaje: "Mundo comprobado. El servidor se reinicia con él en unos segundos." }));
      // once the answer is out, OR the uploader has already left (end()'s callback never runs then, and the server stayed busy)
      await new Promise<void>((done) => finished(res, () => done()));
      cambiando = true;
    } catch (e) {
      await limpiar();
      if (e instanceof ErrorZip) { this.log(`[mundo] zip rechazado (${e.regla})`); return json(422, { error: `Ese zip no vale: ${e.message}.`, regla: e.regla }); }
      this.log(`[mundo] no pude recibir el zip: ${String((e as Error)?.message ?? e)}`);
      if (!res.headersSent) json(500, { error: "El servidor no pudo guardar el zip; avisa a quien lo administra." });
    } finally { if (!cambiando) this.ocupada = false; }
    if (cambiando) await this.cambiar(nuevo, datos, padre);
  }

  private async cambiar(nuevo: string, datos: string, padre: string): Promise<void> {
    try {
      await this.o.apagar();
      const guardadas = this.o.mundo
        ? await cambiarPartes(padre, cambiosDeMundo(nuevo))
        : [await cambiarDatos(datos, join(nuevo, "datos"))].filter((x): x is string => !!x);
      this.log(`[mundo] mundo nuevo en ${this.o.mundo ? padre : datos}${guardadas.length ? `; el anterior queda en ${guardadas.map((g) => basename(g)).join(", ")}` : ""}`);
    } catch (e) {
      this.log(`[mundo] no pude cambiar el mundo (sigue el de antes): ${String((e as Error)?.message ?? e)}`);
    }
    // a note left behind = the swap could not be undone: the next start finishes it, and needs the staging folder
    if (!existsSync(join(padre, CAMBIO_NOTA))) await rm(nuevo, { recursive: true, force: true }).catch(() => {});
    this.o.reiniciar();
  }
}


const MAL_MODO = "Ese modo no existe: modo=copia o modo=plantilla.";
const DEMASIADOS = "Demasiados códigos equivocados: espera 10 minutos.";
