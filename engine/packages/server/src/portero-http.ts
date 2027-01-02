// H3: the gatekeeper's HTTP door. It listens (the integrator calls .listen) in front of a world that may be asleep.
//   awake  → a streaming reverse proxy to 127.0.0.1:<port> (HTTP and WebSocket upgrade), Host / method / path / body kept as they came
//   asleep → answers by itself; ONLY a real page entry (GET / or /index.html as a browser navigation) or a WebSocket wakes the world
// Never wakes for: /status /health (answered here: dormido:true, conectados:0), /metrics*, HEAD, cover/thumbnails, prefetch, the worlds
// web's own GET / (UA numinia-worlds-room asking text/html), the door's state endpoint, or any other request (those get 503 «dormido»).
// A POST is forwarded once and never retried. Nothing is logged and no error text reaches a client: it may carry paths or keys.
import http from "node:http";
import net from "node:net";
import type { IncomingMessage, Server, ServerResponse } from "node:http";
import type { Duplex } from "node:stream";
import { esMedida, NEGADA, peticionLocal } from "./rutas.ts";
import { elegirIdioma, ESTADO_URL, intentos, pagina, TEXTO_FALLO, TEXTO_LLENO } from "./portero-espera.ts";
import type { Idioma, Intento } from "./portero-espera.ts";

export type OpPuerta = {
  disponibilidad?: () => number; // a vacancy invalidates an earlier full answer, even during its cooldown
  actual: () => number | undefined;                                  // live internal port of the world, or undefined while asleep
  despertar: () => Promise<number | null>;                           // ready port; null = full; rejects = failed to start
  ficha?: (req: IncomingMessage, res: ServerResponse) => boolean;    // true if it already answered a PASSIVE read while asleep (parent's card)
  esperaMs?: number;                                                 // how long a navigation holds for a fast wake before showing the screen (400)
  memoriaMs?: number;                                                // how long a «full»/«failed» result is remembered, so nothing loops (5000)
};

const HOP = new Set(["connection", "keep-alive", "proxy-connection", "proxy-authenticate", "proxy-authorization", "te", "trailer", "upgrade", "expect"]);
const SEGURIDAD = {
  "cache-control": "no-store",
  "referrer-policy": "no-referrer",
  "x-content-type-options": "nosniff",
  "content-security-policy": "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; form-action 'none'",
};
const MSG_LLENO = `${TEXTO_LLENO.es} / ${TEXTO_LLENO.en}`;
const MSG_FALLO = `${TEXTO_FALLO.es} / ${TEXTO_FALLO.en}`;

const rutaDe = (url: string | undefined) => { const u = String(url ?? "/"); const i = u.search(/[?#]/); return i < 0 ? u : u.slice(0, i); };
const un = (v: string | string[] | undefined) => (Array.isArray(v) ? v.join(",") : v ?? "");

// A prefetch / prerender / preview is not a person arriving.
const esPrecarga = (h: IncomingMessage["headers"]) =>
  /prefetch|prerender|preview/i.test(`${un(h.purpose)} ${un(h["sec-purpose"])} ${un(h["x-moz"])} ${un(h["x-purpose"])}`);

// A real navigation: GET of the page itself, asked as a document, not by the worlds web, not a prefetch.
export function esNavegacion(req: IncomingMessage): boolean {
  if (req.method !== "GET") return false;
  const p = rutaDe(req.url);
  if (p !== "/" && p !== "/index.html") return false;
  const h = req.headers;
  if (esPrecarga(h)) return false;
  const accept = un(h.accept).toLowerCase();
  if (/numinia-worlds-room/i.test(un(h["user-agent"])) && accept.includes("text/html")) return false;
  const modo = un(h["sec-fetch-mode"]).toLowerCase(), destino = un(h["sec-fetch-dest"]).toLowerCase();
  if (modo && modo !== "navigate") return false;
  if (destino && destino !== "document" && destino !== "iframe" && destino !== "frame") return false;
  return accept === "" || accept.includes("text/html") || accept.includes("*/*");
}

// Serves a small answer; HEAD gets the headers only.
function responder(req: IncomingMessage, res: ServerResponse, estado: number, tipo: string, cuerpo: string, extra: Record<string, string> = {}): void {
  if (res.headersSent || res.destroyed) return void res.destroy();
  const b = Buffer.from(cuerpo);
  res.writeHead(estado, { "content-type": tipo, "content-length": b.length, ...SEGURIDAD, ...extra });
  res.end(req.method === "HEAD" ? undefined : b);
}
const json = (req: IncomingMessage, res: ServerResponse, estado: number, o: unknown, extra: Record<string, string> = {}) =>
  responder(req, res, estado, "application/json; charset=utf-8", JSON.stringify(o), extra);
const html = (req: IncomingMessage, res: ServerResponse, estado: number, cuerpo: string, extra: Record<string, string> = {}) =>
  responder(req, res, estado, "text/html; charset=utf-8", cuerpo, extra);

export function puerta(op: OpPuerta): Server {
  const esperaMs = op.esperaMs ?? 400;
  const memoria = intentos(op.despertar, Date.now, op.memoriaMs ?? 5000, op.disponibilidad);
  const vivos = new Set<() => void>(); // every proxied exchange and tunnel, so closing the door closes them too

  const pantalla = (req: IncomingMessage, res: ServerResponse, it: Pick<Intento, "estado">) => {
    const idioma: Idioma = elegirIdioma(un(req.headers["accept-language"]));
    if (it.estado === "lleno") return html(req, res, 503, pagina("lleno", idioma), { "retry-after": "30" });
    if (it.estado === "fallo") return html(req, res, 502, pagina("fallo", idioma), { "retry-after": "10" });
    return html(req, res, 200, pagina("espera", idioma));
  };

  function proxy(req: IncomingMessage, res: ServerResponse, puerto: number): void {
    // the world sees this proxy as a local caller: the measurements are refused to outsiders here (rutas.ts)
    if (process.env.MOTOR_METRICAS !== "abiertas" && esMedida(rutaDe(req.url)) && !peticionLocal(req)) return json(req, res, 403, NEGADA);
    const cabeceras: http.OutgoingHttpHeaders = {};
    for (const [k, v] of Object.entries(req.headers)) if (!HOP.has(k)) cabeceras[k] = v; // Host stays as the client sent it
    const arriba = http.request({ host: "127.0.0.1", port: puerto, method: req.method, path: req.url, headers: cabeceras, agent: false });
    const soltar = () => { arriba.destroy(); req.destroy(); res.destroy(); };
    vivos.add(soltar);
    const fin = () => vivos.delete(soltar);
    res.once("close", () => { fin(); if (!res.writableFinished) arriba.destroy(); });
    req.once("aborted", () => arriba.destroy());
    arriba.once("response", (pr) => {
      const crudas: string[] = [];
      for (let i = 0; i + 1 < pr.rawHeaders.length; i += 2) if (!HOP.has(pr.rawHeaders[i].toLowerCase())) crudas.push(pr.rawHeaders[i], pr.rawHeaders[i + 1]);
      res.writeHead(pr.statusCode ?? 502, pr.statusMessage, crudas);
      res.flushHeaders();
      pr.once("error", () => res.destroy());
      pr.once("aborted", () => res.destroy());
      pr.pipe(res);
      res.once("close", () => pr.destroy());
    });
    arriba.once("error", () => { // before the answer: 502 once; after it: cut. Never retried (a POST must not run twice)
      if (!res.headersSent && !res.destroyed) json(req, res, 502, { error: "fallo", mensaje: MSG_FALLO }, { "retry-after": "10" });
      else res.destroy();
    });
    req.once("error", () => arriba.destroy());
    req.pipe(arriba);
  }

  // Asleep: only the passive questions are answered, nothing is started.
  function frio(req: IncomingMessage, res: ServerResponse): void {
    const leer = req.method === "GET" || req.method === "HEAD";
    if (leer && op.ficha) { let hecho = false; try { hecho = op.ficha(req, res) === true; } catch { hecho = res.headersSent; } if (hecho || res.headersSent) return; }
    const p = rutaDe(req.url);
    if (leer && (p === "/status" || p === "/health")) return json(req, res, 200, { ok: true, dormido: true, conectados: 0, estado: "dormido" });
    json(req, res, 503, { error: "dormido", dormido: true, conectados: 0, mensaje: "Mundo dormido: abre la página para despertarlo / World asleep: open the page to wake it" }, { "retry-after": "5" });
  }

  async function navegacionFria(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const it = memoria.obtener();
    if (it.estado === "despertando") {
      let t: ReturnType<typeof setTimeout> | undefined;
      await Promise.race([it.hecho, new Promise<void>((ok) => { t = setTimeout(ok, esperaMs); })]);
      clearTimeout(t);
    }
    if (res.destroyed || res.writableEnded) return;
    if (it.estado === "listo" && it.puerto !== null) return proxy(req, res, it.puerto);
    pantalla(req, res, it);
  }

  async function navegacionCaliente(req: IncomingMessage, res: ServerResponse): Promise<void> {
    let puerto: number | null | undefined;
    try { puerto = await op.despertar(); } catch { puerto = op.actual(); if (puerto === undefined) return pantalla(req, res, { estado: "fallo" }); }
    if (res.destroyed || res.writableEnded) return;
    if (puerto === null) return pantalla(req, res, { estado: "lleno" });
    proxy(req, res, puerto);
  }

  async function atender(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const vivo = op.actual();
    if (rutaDe(req.url) === ESTADO_URL && (req.method === "GET" || req.method === "HEAD")) {
      const u = memoria.ultimo();
      const estado = vivo !== undefined ? "listo" : u && (u.estado !== "listo" || Date.now() - u.fin < memoria.memoriaMs) ? u.estado : "dormido";
      return json(req, res, 200, { estado });
    }
    if (vivo === undefined) return esNavegacion(req) ? navegacionFria(req, res) : frio(req, res);
    if (esNavegacion(req)) return navegacionCaliente(req, res);
    proxy(req, res, vivo);
  }

  // WebSocket: wakes, waits for the world, then tunnels the raw upgrade (path, query, Host and every header exactly as received).
  function rechazarSocket(socket: Duplex, estado: number, texto: string, msg: string): void {
    if (socket.destroyed) return;
    const b = Buffer.from(`${msg}\n`);
    socket.end(`HTTP/1.1 ${estado} ${texto}\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Length: ${b.length}\r\nRetry-After: 30\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n${b}`);
  }
  async function subir(req: IncomingMessage, socket: Duplex, head: Buffer): Promise<void> {
    let cerrado = false; socket.once("close", () => { cerrado = true; }); socket.once("end", () => { cerrado = true; });
    if (un(req.headers.upgrade).toLowerCase() !== "websocket") return rechazarSocket(socket, 400, "Bad Request", "WebSocket only / Solo WebSocket");
    let puerto = op.actual();
    if (puerto === undefined) {
      const it = memoria.obtener();
      socket.resume(); // an upgrade socket is paused: read it, or a person who left while the world wakes would go unnoticed
      await it.hecho;
      if (cerrado || socket.destroyed) return void socket.destroy();
      if (it.estado === "lleno") return rechazarSocket(socket, 503, "Service Unavailable", MSG_LLENO);
      if (it.estado !== "listo" || it.puerto === null) return rechazarSocket(socket, 502, "Bad Gateway", MSG_FALLO);
      puerto = it.puerto;
    }
    const arriba = net.connect({ host: "127.0.0.1", port: puerto });
    const soltar = () => { arriba.destroy(); socket.destroy(); };
    vivos.add(soltar);
    let respondio = false;
    const cierra = () => { vivos.delete(soltar); socket.destroy(); arriba.destroy(); };
    arriba.once("close", cierra); socket.once("close", cierra);
    arriba.on("error", () => { if (!respondio) rechazarSocket(socket, 502, "Bad Gateway", MSG_FALLO); });
    socket.on("error", () => arriba.destroy());
    arriba.once("data", () => { respondio = true; });
    arriba.once("connect", () => {
      const s = socket as net.Socket; s.setTimeout?.(0); s.setNoDelay?.(true); arriba.setNoDelay(true);
      let cabeza = `${req.method} ${req.url} HTTP/${req.httpVersion}\r\n`;
      for (let i = 0; i + 1 < req.rawHeaders.length; i += 2) cabeza += `${req.rawHeaders[i]}: ${req.rawHeaders[i + 1]}\r\n`;
      arriba.write(`${cabeza}\r\n`);
      if (head.length) arriba.write(head);
      socket.pipe(arriba); arriba.pipe(socket);
    });
  }

  const srv = http.createServer((req, res) => {
    atender(req, res).catch(() => { if (!res.headersSent && !res.destroyed) json(req, res, 500, { error: "interno" }); else res.destroy(); });
  });
  srv.requestTimeout = 0;           // uploads and long streams are the world's business; headersTimeout still guards slow openers
  srv.on("upgrade", (req, socket, head) => { socket.on("error", () => {}); void subir(req, socket, head).catch(() => socket.destroy()); });
  const cerrar = srv.close.bind(srv);
  srv.close = ((cb?: (err?: Error) => void) => { for (const f of [...vivos]) f(); srv.closeAllConnections(); return cerrar(cb); }) as Server["close"];
  return srv;
}
